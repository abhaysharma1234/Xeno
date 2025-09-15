import { Request, Response, NextFunction } from 'express';
import * as yup from 'yup';
import { logger } from '../utils/logger';

// Type for validation schemas
type ValidationSchema<T> = yup.ObjectSchema<T>;

// Validation middleware factory
export const validate = <T extends yup.AnyObject>(schema: ValidationSchema<T>) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Validate request against the schema
      await schema.validate(
        {
          body: req.body,
          query: req.query,
          params: req.params,
        },
        { abortEarly: false, stripUnknown: true }
      );

      // If validation passes, proceed to the next middleware
      next();
    } catch (error) {
      if (error instanceof yup.ValidationError) {
        // Format validation errors
        const errors: Record<string, string[]> = {};
        
        error.inner.forEach((err) => {
          if (err.path) {
            const path = err.path.split('.').pop() || 'unknown';
            if (!errors[path]) {
              errors[path] = [];
            }
            errors[path].push(err.message);
          }
        });

        // Log validation error
        logger.warn('Validation failed', { 
          path: req.path, 
          method: req.method,
          errors 
        });

        // Send validation error response
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors,
        });
      }

      // For other types of errors, pass to the error handler
      next(error);
    }
  };
};

// Common validation schemas
export const schemas = {
  // Authentication
  login: yup.object().shape({
    body: yup.object().shape({
      email: yup.string().email('Invalid email format').required('Email is required'),
      password: yup.string().required('Password is required'),
    }),
  }),

  // Tenant
  createTenant: yup.object().shape({
    body: yup.object().shape({
      name: yup.string().required('Name is required'),
      domain: yup.string().required('Domain is required').matches(
        /^[a-z0-9]+(?:[.\-][a-z0-9]+)*$/, 
        'Domain can only contain lowercase letters, numbers, dots, and hyphens'
      ),
    }),
  }),

  // Shopify Store
  connectStore: yup.object().shape({
    body: yup.object().shape({
      shop: yup.string().required('Shop domain is required'),
      accessToken: yup.string().required('Access token is required'),
    }),
  }),

  // Pagination
  pagination: yup.object().shape({
    query: yup.object().shape({
      page: yup.number().integer().min(1).default(1),
      limit: yup.number().integer().min(1).max(100).default(10),
      sort: yup.string().matches(
        /^[a-zA-Z0-9_]+:(asc|desc)$/, 
        'Sort must be in the format field:asc or field:desc'
      ),
    }),
  }),

  // Date range
  dateRange: yup.object().shape({
    query: yup.object().shape({
      startDate: yup.date().required('Start date is required'),
      endDate: yup.date()
        .min(yup.ref('startDate'), 'End date must be after start date')
        .required('End date is required'),
    }),
  }),
};

// Export types for request validation
export type LoginRequest = yup.InferType<typeof schemas.login>['body'];
export type CreateTenantRequest = yup.InferType<typeof schemas.createTenant>['body'];
export type ConnectStoreRequest = yup.InferType<typeof schemas.connectStore>['body'];
export type PaginationQuery = yup.InferType<typeof schemas.pagination>['query'];
export type DateRangeQuery = yup.InferType<typeof schemas.dateRange>['query'];
