import Redis from 'ioredis';
import { logger } from './logger';
import { v4 as uuidv4 } from 'uuid';
import config from '../config';

// Cache key prefix to avoid conflicts
const CACHE_PREFIX = 'xeno:cache:';

// Cache options interface
interface CacheOptions {
  ttl?: number; // Time to live in seconds
  namespace?: string; // Namespace for the cache key
  tags?: string[]; // Tags for cache invalidation
}

// Cache entry interface
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  tags?: string[];
  metadata?: {
    cachedAt: number;
    key: string;
  };
}

/**
 * Cache service for managing cached data with Redis
 */
class CacheService {
  private client: Redis.Redis | null = null;
  private isConnected: boolean = false;
  private connectionPromise: Promise<boolean> | null = null;
  private readonly defaultTtl: number = 3600; // 1 hour in seconds

  constructor() {
    this.initialize();
  }

  /**
   * Initialize Redis connection
   */
  private initialize(): void {
    if (!config.redis?.url) {
      logger.warn('Redis URL not configured, using in-memory cache (not recommended for production)');
      return;
    }

    this.client = new Redis(config.redis.url, {
      retryStrategy: (times) => {
        const delay = Math.min(times * 100, 5000); // Max 5 seconds delay
        return delay;
      },
      reconnectOnError: (err) => {
        const targetError = 'READONLY';
        if (err.message.includes(targetError)) {
          return true; // Reconnect for READONLY errors
        }
        return false;
      },
    });

    // Handle connection events
    this.client.on('connect', () => {
      this.isConnected = true;
      logger.info('Connected to Redis cache');
    });

    this.client.on('error', (error) => {
      logger.error('Redis cache error:', error);
      this.isConnected = false;
    });

    this.client.on('end', () => {
      this.isConnected = false;
      logger.warn('Disconnected from Redis cache');
    });

    // Test the connection
    this.connectionPromise = this.testConnection();
  }

  /**
   * Test Redis connection
   */
  private async testConnection(): Promise<boolean> {
    if (!this.client) return false;

    try {
      await this.client.ping();
      this.isConnected = true;
      return true;
    } catch (error) {
      logger.error('Failed to connect to Redis cache:', error);
      this.isConnected = false;
      return false;
    }
  }

  /**
   * Ensure Redis connection is established
   */
  private async ensureConnection(): Promise<boolean> {
    if (this.isConnected) return true;
    
    if (this.connectionPromise) {
      return this.connectionPromise;
    }
    
    this.connectionPromise = this.testConnection();
    return this.connectionPromise;
  }

  /**
   * Generate a cache key
   */
  private generateKey(key: string, options: CacheOptions = {}): string {
    const namespace = options.namespace ? `${options.namespace}:` : '';
    const tags = options.tags?.length ? `:${options.tags.sort().join(':')}` : '';
    return `${CACHE_PREFIX}${namespace}${key}${tags}`;
  }

  /**
   * Get a value from cache
   */
  public async get<T>(key: string, options: CacheOptions = {}): Promise<T | null> {
    if (!this.client) return null;
    
    await this.ensureConnection();
    
    try {
      const cacheKey = this.generateKey(key, options);
      const data = await this.client.get(cacheKey);
      
      if (!data) return null;
      
      const entry: CacheEntry<T> = JSON.parse(data);
      
      // Check if the entry has expired
      if (entry.expiresAt && Date.now() > entry.expiresAt) {
        await this.client.del(cacheKey); // Remove expired entry
        return null;
      }
      
      return entry.value;
    } catch (error) {
      logger.error('Cache get error:', error);
      return null;
    }
  }

  /**
   * Set a value in cache
   */
  public async set<T>(
    key: string,
    value: T,
    options: CacheOptions = {}
  ): Promise<boolean> {
    if (!this.client) return false;
    
    await this.ensureConnection();
    
    try {
      const ttl = options.ttl ?? this.defaultTtl;
      const expiresAt = Date.now() + ttl * 1000;
      
      const entry: CacheEntry<T> = {
        value,
        expiresAt,
        tags: options.tags,
        metadata: {
          cachedAt: Date.now(),
          key: this.generateKey(key, options),
        },
      };
      
      const cacheKey = this.generateKey(key, options);
      const serialized = JSON.stringify(entry);
      
      if (ttl > 0) {
        await this.client.setex(cacheKey, ttl, serialized);
      } else {
        await this.client.set(cacheKey, serialized);
      }
      
      // If tags are provided, store the key in tag sets for invalidation
      if (options.tags?.length) {
        await this.addKeyToTags(cacheKey, options.tags);
      }
      
      return true;
    } catch (error) {
      logger.error('Cache set error:', error);
      return false;
    }
  }
  
  /**
   * Delete a value from cache
   */
  public async del(key: string, options: CacheOptions = {}): Promise<boolean> {
    if (!this.client) return false;
    
    await this.ensureConnection();
    
    try {
      const cacheKey = this.generateKey(key, options);
      const result = await this.client.del(cacheKey);
      return result > 0;
    } catch (error) {
      logger.error('Cache delete error:', error);
      return false;
    }
  }
  
  /**
   * Clear all cache entries (use with caution in production)
   */
  public async clear(): Promise<boolean> {
    if (!this.client) return false;
    
    await this.ensureConnection();
    
    try {
      const keys = await this.client.keys(`${CACHE_PREFIX}*`);
      if (keys.length === 0) return true;
      
      const pipeline = this.client.pipeline();
      keys.forEach(key => pipeline.del(key));
      await pipeline.exec();
      
      return true;
    } catch (error) {
      logger.error('Cache clear error:', error);
      return false;
    }
  }
  
  /**
   * Invalidate cache entries by tags
   */
  public async invalidateTags(tags: string[]): Promise<boolean> {
    if (!this.client || !tags.length) return false;
    
    await this.ensureConnection();
    
    try {
      const pipeline = this.client.pipeline();
      let keysToDelete: string[] = [];
      
      // Get all keys for each tag
      for (const tag of tags) {
        const tagKey = `${CACHE_PREFIX}tag:${tag}`;
        const keys = await this.client.smembers(tagKey);
        keysToDelete = [...keysToDelete, ...keys];
        
        // Remove the tag set
        pipeline.del(tagKey);
      }
      
      // Remove all cached entries
      if (keysToDelete.length > 0) {
        // Remove duplicates
        const uniqueKeys = [...new Set(keysToDelete)];
        uniqueKeys.forEach(key => pipeline.del(key));
      }
      
      await pipeline.exec();
      return true;
    } catch (error) {
      logger.error('Cache invalidate tags error:', error);
      return false;
    }
  }
  
  /**
   * Add a key to tag sets for invalidation
   */
  private async addKeyToTags(key: string, tags: string[]): Promise<void> {
    if (!this.client) return;
    
    try {
      const pipeline = this.client.pipeline();
      
      for (const tag of tags) {
        const tagKey = `${CACHE_PREFIX}tag:${tag}`;
        pipeline.sadd(tagKey, key);
      }
      
      await pipeline.exec();
    } catch (error) {
      logger.error('Error adding key to tag sets:', error);
    }
  }
  
  /**
   * Get or set a value from cache, using a callback to fetch if not found
   */
  public async getOrSet<T>(
    key: string,
    callback: () => Promise<T>,
    options: CacheOptions = {}
  ): Promise<T> {
    const cached = await this.get<T>(key, options);
    
    if (cached !== null) {
      return cached;
    }
    
    const value = await callback();
    await this.set(key, value, options);
    
    return value;
  }
  
  /**
   * Get cache statistics
   */
  public async getStats(): Promise<{
    connected: boolean;
    keys: number;
    memory: Record<string, any> | null;
  }> {
    if (!this.client) {
      return {
        connected: false,
        keys: 0,
        memory: null,
      };
    }
    
    try {
      await this.ensureConnection();
      
      const [keys, memory] = await Promise.all([
        this.client.keys(`${CACHE_PREFIX}*`),
        this.client.info('memory').then(info => {
          const lines = info.split('\r\n');
          const memoryInfo: Record<string, any> = {};
          
          for (const line of lines) {
            if (!line || line.startsWith('#')) continue;
            const [key, value] = line.split(':');
            if (key && value) {
              memoryInfo[key.trim()] = value.trim();
            }
          }
          
          return memoryInfo;
        }).catch(() => null),
      ]);
      
      return {
        connected: this.isConnected,
        keys: keys.length,
        memory,
      };
    } catch (error) {
      logger.error('Error getting cache stats:', error);
      return {
        connected: this.isConnected,
        keys: 0,
        memory: null,
      };
    }
  }
}

// Create a singleton instance
export const cache = new CacheService();

export default cache;
