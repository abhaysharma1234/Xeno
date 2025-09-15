import dotenv from 'dotenv';
import path from 'path';
import { logger } from './logger';

// Load environment variables from .env file
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

// Define environment variable types
interface EnvVars {
  // Server
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;
  HOST: string;
  APP_URL: string;
  
  // Database
  DATABASE_URI: string;
  DATABASE_NAME: string;
  
  // JWT
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  JWT_REFRESH_SECRET: string;
  JWT_REFRESH_EXPIRES_IN: string;
  
  // Shopify
  SHOPIFY_API_KEY: string;
  SHOPIFY_API_SECRET: string;
  SHOPIFY_SCOPES: string;
  SHOPIFY_HOST_NAME: string;
  SHOPIFY_API_VERSION: string;
  SHOPIFY_IS_EMBEDDED_APP: boolean;
  
  // Email
  EMAIL_HOST: string;
  EMAIL_PORT: number;
  EMAIL_USER: string;
  EMAIL_PASSWORD: string;
  EMAIL_FROM: string;
  EMAIL_FROM_NAME: string;
  
  // Redis (for caching/rate limiting)
  REDIS_URL?: string;
  
  // Logging
  LOG_LEVEL: 'error' | 'warn' | 'info' | 'http' | 'verbose' | 'debug' | 'silly';
  
  // Other
  API_PREFIX: string;
  CORS_ORIGIN: string;
  RATE_LIMIT_WINDOW_MS: number;
  RATE_LIMIT_MAX: number;
}

// Default values for environment variables
const defaults: Partial<EnvVars> = {
  NODE_ENV: 'development',
  PORT: 5001,
  HOST: '0.0.0.0',
  APP_URL: 'http://localhost:5001',
  
  // Database
  DATABASE_URI: 'mongodb://localhost:27017',
  DATABASE_NAME: 'xeno-fde',
  
  // JWT
  JWT_EXPIRES_IN: '1d',
  JWT_REFRESH_EXPIRES_IN: '7d',
  
  // Shopify
  SHOPIFY_API_VERSION: '2024-01',
  SHOPIFY_IS_EMBEDDED_APP: true,
  
  // Email
  EMAIL_PORT: 587,
  
  // Logging
  LOG_LEVEL: 'info',
  
  // Other
  API_PREFIX: '/api',
  CORS_ORIGIN: '*',
  RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  RATE_LIMIT_MAX: 100, // 100 requests per windowMs
};

// Required environment variables
const requiredVars: (keyof EnvVars)[] = [
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'SHOPIFY_API_KEY',
  'SHOPIFY_API_SECRET',
  'SHOPIFY_SCOPES',
  'SHOPIFY_HOST_NAME',
  'EMAIL_HOST',
  'EMAIL_USER',
  'EMAIL_PASSWORD',
  'EMAIL_FROM',
  'EMAIL_FROM_NAME',
];

// Validate environment variables
const validateEnvVars = (): void => {
  const missingVars = requiredVars.filter(
    (key) => !process.env[key] && defaults[key as keyof typeof defaults] === undefined
  );

  if (missingVars.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingVars.join(', ')}`
    );
  }
};

// Get environment variable with default value
const getEnv = <K extends keyof EnvVars>(
  key: K,
  defaultValue?: EnvVars[K]
): EnvVars[K] => {
  const value = process.env[key] as string | undefined;
  
  if (value === undefined && defaultValue === undefined) {
    throw new Error(`Environment variable ${key} is not defined and has no default value`);
  }
  
  // Return default value if environment variable is not set
  if (value === undefined) {
    return defaultValue as EnvVars[K];
  }
  
  // Convert value to appropriate type
  if (typeof defaultValue === 'number') {
    return parseInt(value, 10) as EnvVars[K];
  }
  
  if (typeof defaultValue === 'boolean') {
    return (value === 'true' || value === '1') as EnvVars[K];
  }
  
  return value as EnvVars[K];
};

// Get all environment variables with defaults
const getEnvVars = (): EnvVars => {
  // Validate required environment variables
  validateEnvVars();
  
  // Build environment variables object with defaults
  const env: Partial<EnvVars> = {};
  
  // Set default values
  Object.entries(defaults).forEach(([key, value]) => {
    env[key as keyof EnvVars] = getEnv(key as keyof EnvVars, value as any);
  });
  
  // Set values from process.env (overriding defaults)
  Object.keys(process.env).forEach((key) => {
    if (key in defaults) {
      env[key as keyof EnvVars] = getEnv(key as keyof EnvVars);
    }
  });
  
  // Special handling for database URL
  if (!env.DATABASE_URI.includes('mongodb://')) {
    env.DATABASE_URI = `mongodb://${env.DATABASE_URI}`;
  }
  
  // Ensure database name is included in the URI
  if (!env.DATABASE_URI.includes(env.DATABASE_NAME) && !env.DATABASE_URI.includes('?')) {
    env.DATABASE_URI = `${env.DATABASE_URI}/${env.DATABASE_NAME}`;
  }
  
  return env as EnvVars;
};

// Initialize environment variables
const env = getEnvVars();

// Log environment configuration (without sensitive data)
const logEnvConfig = (): void => {
  const safeEnv = { ...env } as Record<string, any>;
  
  // Hide sensitive data
  const sensitiveKeys = [
    'JWT_SECRET',
    'JWT_REFRESH_SECRET',
    'SHOPIFY_API_SECRET',
    'EMAIL_PASSWORD',
  ];
  
  sensitiveKeys.forEach((key) => {
    if (key in safeEnv) {
      safeEnv[key] = '***';
    }
  });
  
  logger.info('Environment configuration:', safeEnv);
};

// Log environment configuration on startup
if (process.env.NODE_ENV !== 'test') {
  logEnvConfig();
}

export { env, getEnv };
export type { EnvVars };
