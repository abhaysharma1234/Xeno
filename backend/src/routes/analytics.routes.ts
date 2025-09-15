import { Router } from 'express';
import { query } from 'express-validator';
import { validate, asyncHandler } from '../middleware';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { Order, Customer, Product } from '../models';
import { logger } from '../utils/logger';
import moment from 'moment';

const router = Router();

// Apply authentication middleware to all routes
router.use(authenticate);
router.use(authorize(['admin', 'user']));

/**
 * @route   GET /api/analytics/summary
 * @desc    Get summary statistics for the tenant
 * @access  Private
 */
router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const tenantId = req.tenant._id;
    
    // Get counts
    const [totalCustomers, totalProducts, totalOrders] = await Promise.all([
      Customer.countDocuments({ tenantId }),
      Product.countDocuments({ tenantId }),
      Order.countDocuments({ tenantId }),
    ]);
    
    // Get total revenue
    const revenueResult = await Order.aggregate([
      { $match: { tenantId } },
      { $group: { _id: null, total: { $sum: { $toDouble: '$totalPrice' } } } },
    ]);
    
    const totalRevenue = revenueResult[0]?.total || 0;
    
    // Get recent orders
    const recentOrders = await Order.find({ tenantId })
      .sort({ orderCreatedAt: -1 })
      .limit(5)
      .populate('customerId', 'name email')
      .select('orderNumber totalPrice financialStatus orderCreatedAt');
    
    // Get sales by period (last 7 days)
    const sevenDaysAgo = moment().subtract(7, 'days').startOf('day').toDate();
    
    const salesByDay = await Order.aggregate([
      { 
        $match: { 
          tenantId,
          orderCreatedAt: { $gte: sevenDaysAgo },
          financialStatus: 'paid'
        } 
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$orderCreatedAt' } },
          total: { $sum: { $toDouble: '$totalPrice' } },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);
    
    // Get top products
    const topProducts = await Order.aggregate([
      { $match: { tenantId } },
      { $unwind: '$lineItems' },
      {
        $group: {
          _id: '$lineItems.productId',
          name: { $first: '$lineItems.title' },
          totalSold: { $sum: '$lineItems.quantity' },
          totalRevenue: { $sum: { $multiply: [{ $toDouble: '$lineItems.price' }, '$lineItems.quantity'] } }
        }
      },
      { $sort: { totalRevenue: -1 } },
      { $limit: 5 }
    ]);
    
    res.json({
      success: true,
      data: {
        summary: {
          totalCustomers,
          totalProducts,
          totalOrders,
          totalRevenue: totalRevenue.toFixed(2)
        },
        recentOrders,
        salesByDay,
        topProducts
      }
    });
  })
);

/**
 * @route   GET /api/analytics/customers
 * @desc    Get customer analytics
 * @access  Private
 */
router.get(
  '/customers',
  [
    query('startDate').optional().isISO8601().toDate(),
    query('endDate').optional().isISO8601().toDate(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { startDate, endDate } = req.query;
    const tenantId = req.tenant._id;
    
    const match: any = { tenantId };
    
    // Apply date filters if provided
    if (startDate || endDate) {
      match.createdAt = {};
      if (startDate) match.createdAt.$gte = new Date(startDate as string);
      if (endDate) match.createdAt.$lte = new Date(endDate as string);
    }
    
    // Get customer count by date
    const customersByDate = await Customer.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);
    
    // Get customer count by location
    const customersByLocation = await Customer.aggregate([
      { 
        $match: { 
          ...match,
          'addresses.country': { $exists: true, $ne: '' }
        } 
      },
      {
        $group: {
          _id: '$addresses.country',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);
    
    // Get top customers by spending
    const topCustomers = await Order.aggregate([
      { $match: { tenantId } },
      {
        $group: {
          _id: '$customerId',
          name: { $first: '$customerName' },
          email: { $first: '$contactEmail' },
          orderCount: { $sum: 1 },
          totalSpent: { $sum: { $toDouble: '$totalPrice' } }
        }
      },
      { $sort: { totalSpent: -1 } },
      { $limit: 10 },
      {
        $project: {
          _id: 1,
          name: 1,
          email: 1,
          orderCount: 1,
          totalSpent: { $round: ['$totalSpent', 2] }
        }
      }
    ]);
    
    res.json({
      success: true,
      data: {
        customersByDate,
        customersByLocation,
        topCustomers
      }
    });
  })
);

/**
 * @route   GET /api/analytics/sales
 * @desc    Get sales analytics
 * @access  Private
 */
router.get(
  '/sales',
  [
    query('startDate').optional().isISO8601().toDate(),
    query('endDate').optional().isISO8601().toDate(),
    query('groupBy')
      .optional()
      .isIn(['day', 'week', 'month', 'year'])
      .withMessage("groupBy must be one of 'day', 'week', 'month', 'year'"),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { startDate, endDate, groupBy = 'day' } = req.query;
    const tenantId = req.tenant._id;
    
    const match: any = { 
      tenantId,
      financialStatus: 'paid' 
    };
    
    // Apply date filters
    if (startDate || endDate) {
      match.orderCreatedAt = {};
      if (startDate) match.orderCreatedAt.$gte = new Date(startDate as string);
      if (endDate) match.orderCreatedAt.$lte = new Date(endDate as string);
    }
    
    // Determine date format based on groupBy
    let dateFormat = '%Y-%m-%d';
    if (groupBy === 'week') dateFormat = '%Y-%U';
    else if (groupBy === 'month') dateFormat = '%Y-%m';
    else if (groupBy === 'year') dateFormat = '%Y';
    
    // Get sales by period
    const salesByPeriod = await Order.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: dateFormat, date: '$orderCreatedAt' } },
          totalSales: { $sum: { $toDouble: '$totalPrice' } },
          orderCount: { $sum: 1 },
          averageOrderValue: { $avg: { $toDouble: '$totalPrice' } }
        }
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          date: '$_id',
          totalSales: { $round: ['$totalSales', 2] },
          orderCount: 1,
          averageOrderValue: { $round: ['$averageOrderValue', 2] }
        }
      }
    ]);
    
    // Get sales by payment method
    const salesByPaymentMethod = await Order.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $arrayElemAt: ['$paymentGatewayNames', 0] },
          totalSales: { $sum: { $toDouble: '$totalPrice' } },
          orderCount: { $sum: 1 }
        }
      },
      { $sort: { totalSales: -1 } },
      {
        $project: {
          _id: 0,
          paymentMethod: { $ifNull: ['$_id', 'Unknown'] },
          totalSales: { $round: ['$totalSales', 2] },
          orderCount: 1
        }
      }
    ]);
    
    res.json({
      success: true,
      data: {
        salesByPeriod,
        salesByPaymentMethod
      }
    });
  })
);

export default router;
