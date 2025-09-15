# Xeno FDE Internship - Backend

This is the backend service for the Xeno FDE Internship Assignment - Shopify Data Ingestion & Insights Service.

## Features

- Multi-tenant architecture for data isolation
- Shopify API integration for data ingestion
- RESTful API endpoints for data access
- MongoDB for data storage
- Authentication and authorization
- Webhook handling for real-time updates
- Data synchronization scheduler

## Prerequisites

- Node.js (v16 or higher)
- npm (v8 or higher)
- MongoDB (v6 or higher)
- Shopify Partner Account (for app credentials)

## Setup

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create a `.env` file in the root directory with the following variables:
   ```
   # Server
   PORT=5001
   NODE_ENV=development
   
   # MongoDB
   DATABASE_URI=mongodb://localhost:27017/xeno-fde
   
   # Shopify
   SHOPIFY_API_KEY=your_shopify_api_key
   SHOPIFY_API_SECRET=your_shopify_api_secret
   SHOPIFY_SCOPES=read_products,write_products,read_customers,write_customers,read_orders,write_orders
   SHOPIFY_HOST_NAME=your-app-hostname.ngrok.io
   SHOPIFY_API_VERSION=2024-01
   SHOPIFY_IS_EMBEDDED_APP=true
   
   # JWT
   JWT_SECRET=your_jwt_secret
   JWT_EXPIRES_IN=1d
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```

## API Endpoints

### Health Check
- `GET /api/health` - Check if the API is running

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/register` - Register a new user
- `POST /api/auth/refresh-token` - Refresh access token

### Tenants
- `GET /api/tenants` - Get all tenants (admin only)
- `POST /api/tenants` - Create a new tenant
- `GET /api/tenants/:id` - Get tenant by ID
- `PUT /api/tenants/:id` - Update tenant
- `DELETE /api/tenants/:id` - Delete tenant

### Shopify Stores
- `GET /api/stores` - Get all stores for current tenant
- `POST /api/stores/connect` - Connect a new Shopify store
- `GET /api/stores/:id` - Get store by ID
- `DELETE /api/stores/:id` - Disconnect store
- `POST /api/stores/:id/sync` - Manually trigger data sync

### Data
- `GET /api/customers` - Get customers
- `GET /api/products` - Get products
- `GET /api/orders` - Get orders
- `GET /api/analytics/summary` - Get business summary

## Development

### Scripts
- `npm run dev` - Start development server with hot-reload
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm test` - Run tests
- `npm run lint` - Run ESLint
- `npm run format` - Format code with Prettier

### Code Style
- Use TypeScript for type safety
- Follow Airbnb JavaScript Style Guide
- Use ESLint and Prettier for code formatting
- Write tests for all new features

## Deployment

1. Build the application:
   ```bash
   npm run build
   ```

2. Set environment variables in your production environment

3. Start the production server:
   ```bash
   npm start
   ```

## License

This project is licensed under the MIT License.
