import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { logger } from '../utils/logger';
import config from '../config';
import Redis from 'ioredis';
import { errorResponse } from '../utils/apiResponse';

// Redis client for distributed rate limiting
let redisClient: Redis | null = null;

// Initialize Redis client if REDIS_URL is provided
if (config.redis?.url) {
  redisClient = new Redis(config.redis.url, {
    connectTimeout: 10000,
    retryStrategy: (times) => {
      const delay = Math.min(times * 50, 2000);
      return delay;
    },
  });

  redisClient.on('error', (err) => {
    logger.error('Redis error:', err);
  });

  redisClient.on('connect', () => {
    logger.info('Connected to Redis for rate limiting');
  });
}

// In-memory store for rate limiting (fallback if Redis is not available)
const memoryStore = new Map<string, { count: number; resetTime: number }>();

/**
 * Custom rate limit store that works with both Redis and in-memory
 */
const customStore = {
  // Increment the counter for the given key
  async increment(key: string): Promise<{ totalHits: number; resetTime: Date }> {
    const now = Date.now();
    const windowMs = config.rateLimit.windowMs;
    const max = config.rateLimit.max;
    
    // Use Redis if available
    if (redisClient) {
      try {
        const pipeline = redisClient.pipeline();
        const keyWithPrefix = `rate-limit:${key}`;
        
        // Start a new time window if it doesn't exist
        pipeline.set(keyWithPrefix, 0, 'PX', windowMs, 'NX');
        
        // Increment the counter and get TTL
        pipeline.incr(keyWithPrefix);
        pipeline.pttl(keyWithPrefix);
        
        const results = await pipeline.exec();
        
        // Handle pipeline results
        const totalHits = results?.[1]?.[1] as number || 1;
        const ttl = (results?.[2]?.[1] as number) || windowMs;
        
        return {
          totalHits,
          resetTime: new Date(now + ttl),
        };
      } catch (error) {
        logger.error('Redis rate limit error, falling back to in-memory:', error);
      }
    }
    
    // Fallback to in-memory store
    const entry = memoryStore.get(key) || { count: 0, resetTime: now + windowMs };
    
    // Reset the counter if the window has passed
    if (now > entry.resetTime) {
      entry.count = 0;
      entry.resetTime = now + windowMs;
    }
    
    // Increment the counter
    entry.count += 1;
    memoryStore.set(key, entry);
    
    // Clean up old entries (to prevent memory leaks)
    if (memoryStore.size > 1000) {
      for (const [k, v] of memoryStore.entries()) {
        if (now > v.resetTime + windowMs) {
          memoryStore.delete(k);
        }
      }
    }
    
    return {
      totalHits: entry.count,
      resetTime: new Date(entry.resetTime),
    };
  },
};

/**
 * Rate limiting middleware
 * Applies different rate limits based on the request path and user role
 */
export const rateLimiter = (options: {
  windowMs?: number;
  max?: number;
  message?: string;
  keyGenerator?: (req: Request) => string;
  skip?: (req: Request) => boolean;
} = {}) => {
  const {
    windowMs = config.rateLimit.windowMs,
    max = config.rateLimit.max,
    message = 'Too many requests, please try again later.',
    keyGenerator = (req) => {
      // Default key generator: IP + path + method
      return `${req.ip}:${req.method}:${req.path}`;
    },
    skip = (req) => {
      // Skip rate limiting for certain paths or users
      return (
        req.path === '/api/health' ||
        req.path.startsWith('/api-docs') ||
        req.user?.role === 'admin' // Admins are not rate limited
      );
    },
  } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Skip rate limiting if configured to do so
      if (skip(req)) {
        return next();
      }

      // Generate a unique key for this request
      const key = keyGenerator(req);
      
      // Get the current rate limit info
      const { totalHits, resetTime } = await customStore.increment(key);
      
      // Set rate limit headers
      res.set({
        'X-RateLimit-Limit': max.toString(),
        'X-RateLimit-Remaining': Math.max(0, max - totalHits).toString(),
        'X-RateLimit-Reset': Math.ceil(resetTime.getTime() / 1000).toString(),
      });
      
      // Check if rate limit is exceeded
      if (totalHits > max) {
        const retryAfter = Math.ceil((resetTime.getTime() - Date.now()) / 1000);
        res.set('Retry-After', retryAfter.toString());
        
        logger.warn('Rate limit exceeded', {
          ip: req.ip,
          method: req.method,
          path: req.path,
          key,
          totalHits,
          max,
        });
        
        return errorResponse(res, message, 429);
      }
      
      next();
    } catch (error) {
      // Fail open in case of errors (don't block requests)
      logger.error('Rate limiting error:', error);
      next();
    }
  };
};

/**
 * Specialized rate limiters for different endpoints
 */
export const authLimiter = rateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 requests per windowMs
  message: 'Too many login attempts, please try again later.',
  keyGenerator: (req) => `auth:${req.ip}`,
});

export const apiLimiter = rateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 100, // Limit each IP to 100 requests per minute
  message: 'Too many API requests, please try again later.',
});

export const publicApiLimiter = rateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 1000, // Limit each IP to 1000 requests per hour
  message: 'Too many public API requests, please try again later.',
});
