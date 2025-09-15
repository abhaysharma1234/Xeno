import mongoose from 'mongoose';
import config from '../config';

// Connect to MongoDB
const connectDB = async (): Promise<void> => {
  try {
    await mongoose.connect(config.database.uri);
    console.log('MongoDB connected successfully');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

export { connectDB };

// Export models
export * from './tenant.model';
export * from './shopify-store.model';
export * from './customer.model';
export * from './product.model';
export * from './order.model';
