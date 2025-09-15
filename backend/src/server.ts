import http from 'http';
import app from './app';
import { connectDB } from './models';
import config from './config';
import { logger } from './utils/logger';

// Create HTTP server
const server = http.createServer(app);
const PORT = config.port;

// Handle uncaught exceptions
process.on('uncaughtException', (error: Error) => {
  logger.error(`Uncaught Exception: ${error.message}`, { error });
  // Close server & exit process
  server.close(() => {
    process.exit(1);
  });
});

// Connect to MongoDB
connectDB()
  .then(() => {
    logger.info('MongoDB connected successfully');
    
    // Start server after successful DB connection
    server.listen(PORT, () => {
      logger.info(`Server is running on port ${PORT}`);
      logger.info(`Environment: ${config.nodeEnv}`);
    });
  })
  .catch((error: Error) => {
    logger.error('Failed to connect to MongoDB', { error });
    process.exit(1);
  });

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason: Error | any, promise: Promise<any>) => {
  logger.error(`Unhandled Rejection at: ${promise}, reason: ${reason?.message || reason}`);
  // Close server & exit process
  server.close(() => {
    process.exit(1);
  });
});

// Handle SIGTERM
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully');
  server.close(() => {
    logger.info('Process terminated');
  });
});

export default server;
