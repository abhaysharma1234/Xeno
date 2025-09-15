import 'module-alias/register';
import 'reflect-metadata';
import 'dotenv/config';
import { connectDB } from './models';
import { logger } from './utils/logger';
import app from './app';
import config from './config';

// Handle uncaught exceptions
process.on('uncaughtException', (error: Error) => {
  logger.error(`Uncaught Exception: ${error.message}`, { error });
  process.exit(1);
});

// Connect to MongoDB
connectDB()
  .then(() => {
    logger.info('MongoDB connected successfully');
    
    // Start the server
    const server = app.listen(config.port, () => {
      logger.info(`Server is running on port ${config.port}`);
      logger.info(`Environment: ${config.nodeEnv}`);
      logger.info(`API Documentation: http://localhost:${config.port}/api-docs`);
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason: Error | any, promise: Promise<any>) => {
      logger.error(`Unhandled Rejection at: ${promise}, reason: ${reason?.message || reason}`);
      
      // Close server & exit process
      server.close(() => {
        process.exit(1);
      });
    });
  })
  .catch((error: Error) => {
    logger.error('Failed to connect to MongoDB', { error });
    process.exit(1);
  });

// Handle SIGTERM
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully');
  process.exit(0);
});
