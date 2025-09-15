import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';
import { ValidationError } from 'yup';
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';
import { MongoError } from 'mongodb';

interface IError extends Error {
  statusCode?: number;
  code?: number;
  errors?: Record<string, string[]>;
}

// Error response interface
interface IErrorResponse {
  success: boolean;
  message: string;
  error?: string;
  errors?: Record<string, string[]>;
  stack?: string;
}

// Error handler middleware
export const errorHandler = (
  err: IError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  // Default error status code
  const statusCode = err.statusCode || 500;
  let errorMessage = err.message || 'Internal Server Error';
  let errors: Record<string, string[]> | undefined;

  // Log the error for debugging
  logger.error(`[${req.method}] ${req.path} >> StatusCode:: ${statusCode}, Message:: ${err.message}`, {
    error: err,
    stack: err.stack,
  });

  // Handle different types of errors
  if (err instanceof ValidationError) {
    // Yup validation error
    errorMessage = 'Validation Error';
    errors = {};
    err.inner.forEach((e) => {
      if (e.path) {
        errors![e.path] = e.errors;
      }
    });
  } else if (err instanceof JsonWebTokenError || err instanceof TokenExpiredError) {
    // JWT errors
    errorMessage = 'Invalid or expired token';
  } else if (err instanceof MongoError) {
    // MongoDB errors
    switch (err.code) {
      case 11000:
        errorMessage = 'Duplicate key error';
        const key = Object.keys((err as any).keyPattern)[0];
        errors = { [key]: [`${key} already exists`] };
        break;
      default:
        errorMessage = 'Database error';
        break;
    }
  }

  // Prepare error response
  const errorResponse: IErrorResponse = {
    success: false,
    message: errorMessage,
  };

  // Add error details in development
  if (process.env.NODE_ENV !== 'production') {
    errorResponse.error = err.message;
    errorResponse.stack = err.stack;
  }

  // Add validation errors if any
  if (errors) {
    errorResponse.errors = errors;
  }

  // Send error response
  res.status(statusCode).json(errorResponse);
};

// 404 Not Found middleware
export const notFoundHandler = (req: Request, res: Response) => {
  logger.error(`404 Not Found - ${req.method} ${req.originalUrl}`);
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
};

// Async error handler wrapper
export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};
