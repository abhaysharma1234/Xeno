import dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

const config = {
  // Server configuration
  port: process.env.PORT || 5001,
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // Shopify API configuration
  shopify: {
    apiKey: process.env.SHOPIFY_API_KEY || '',
    apiSecret: process.env.SHOPIFY_API_SECRET || '',
    scopes: process.env.SHOPIFY_SCOPES?.split(',') || [
      'read_products',
      'write_products',
      'read_customers',
      'write_customers',
      'read_orders',
      'write_orders',
    ],
    hostName: process.env.SHOPIFY_HOST_NAME?.replace(/https?:\/\//, '') || '',
    apiVersion: process.env.SHOPIFY_API_VERSION || '2024-01',
    isEmbeddedApp: process.env.SHOPIFY_IS_EMBEDDED_APP === 'true',
  },

  // Database configuration
  database: {
    uri: process.env.DATABASE_URI || 'mongodb://localhost:27017/xeno-fde',
  },

  // JWT configuration
  jwt: {
    secret: process.env.JWT_SECRET || 'your-secret-key',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  },
};

export default config;
