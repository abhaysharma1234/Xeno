import { Response } from 'express';
import { logger } from './logger';

// Interface for API response
export interface IApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
  error?: string;
  errors?: Record<string, string[]>;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
}

// Success response helper
export const successResponse = <T>(
  res: Response,
  data: T,
  message = 'Success',
  statusCode = 200,
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  }
): Response<IApiResponse<T>> => {
  const response: IApiResponse<T> = {
    success: true,
    message,
    data,
  };

  if (meta) {
    response.meta = meta;
  }

  return res.status(statusCode).json(response);
};

// Error response helper
export const errorResponse = (
  res: Response,
  message: string,
  statusCode = 500,
  error?: any,
  errors?: Record<string, string[]>
): Response<IApiResponse<null>> => {
  // Log the error for debugging
  if (error) {
    logger.error(`[${statusCode}] ${message}`, { error });
  }

  const response: IApiResponse<null> = {
    success: false,
    message,
    error: error?.message || message,
  };

  if (errors) {
    response.errors = errors;
  }

  return res.status(statusCode).json(response);
};

// Validation error response
export const validationErrorResponse = (
  res: Response,
  errors: Record<string, string[]>
): Response<IApiResponse<null>> => {
  return errorResponse(
    res,
    'Validation failed',
    400,
    new Error('One or more validation errors occurred'),
    errors
  );
};

// Not found response
export const notFoundResponse = (
  res: Response,
  resource: string
): Response<IApiResponse<null>> => {
  return errorResponse(res, `${resource} not found`, 404);
};

// Unauthorized response
export const unauthorizedResponse = (
  res: Response,
  message = 'Unauthorized'
): Response<IApiResponse<null>> => {
  return errorResponse(res, message, 401);
};

// Forbidden response
export const forbiddenResponse = (
  res: Response,
  message = 'Forbidden'
): Response<IApiResponse<null>> => {
  return errorResponse(res, message, 403);
};

// Bad request response
export const badRequestResponse = (
  res: Response,
  message = 'Bad request'
): Response<IApiResponse<null>> => {
  return errorResponse(res, message, 400);
};

// Internal server error response
export const internalServerErrorResponse = (
  res: Response,
  error: Error,
  message = 'Internal server error'
): Response<IApiResponse<null>> => {
  return errorResponse(res, message, 500, error);
};
