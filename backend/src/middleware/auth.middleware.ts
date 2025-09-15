import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { get } from 'lodash';
import { logger } from '../utils/logger';
import { Tenant } from '../models';
import config from '../config';

// Extend Express Request interface to include user and tenant
declare global {
  namespace Express {
    interface Request {
      user?: any;
      tenant?: any;
    }
  }
}

// Authentication middleware
export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Get token from header
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'No token, authorization denied',
      });
    }

    // Verify token
    const decoded: any = jwt.verify(token, config.jwt.secret);
    
    // Add user from payload
    req.user = decoded.user;
    
    // Get tenant from subdomain or header
    const tenantId = getTenantId(req);
    
    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required',
      });
    }

    // Verify tenant exists and user has access
    const tenant = await Tenant.findOne({
      _id: tenantId,
      isActive: true,
    });

    if (!tenant) {
      return res.status(403).json({
        success: false,
        message: 'Invalid tenant or access denied',
      });
    }

    // Add tenant to request
    req.tenant = tenant;

    next();
  } catch (error) {
    logger.error('Authentication error', { error });
    
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token',
      });
    }
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired',
      });
    }

    next(error);
  }
};

// Role-based access control middleware
export const authorize = (roles: string | string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'User not authenticated',
        });
      }

      const userRoles = Array.isArray(req.user.role) ? req.user.role : [req.user.role];
      const requiredRoles = Array.isArray(roles) ? roles : [roles];
      
      const hasPermission = requiredRoles.some(role => userRoles.includes(role));
      
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: 'Insufficient permissions',
        });
      }
      
      next();
    } catch (error) {
      next(error);
    }
  };
};

// Get tenant ID from request
const getTenantId = (req: Request): string | null => {
  // Try to get tenant ID from subdomain
  const hostname = req.hostname;
  const subdomain = hostname.split('.')[0];
  
  // Check if subdomain is a valid tenant ID
  if (subdomain && subdomain !== 'www' && subdomain !== 'api') {
    return subdomain;
  }
  
  // Fall back to header
  return req.header('X-Tenant-ID') || null;
};

// Generate JWT token
export const generateToken = (user: any, tenantId: string): string => {
  const payload = {
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
    },
    tenant: tenantId,
  };

  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
};

// Verify JWT token
export const verifyToken = (token: string): any => {
  try {
    return jwt.verify(token, config.jwt.secret);
  } catch (error) {
    throw new Error('Invalid token');
  }
};
