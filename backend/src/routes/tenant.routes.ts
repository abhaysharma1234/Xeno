import { Router } from 'express';
import { body, param } from 'express-validator';
import { validate, asyncHandler } from '../middleware';
import { authenticate, authorize } from '../middleware/auth.middleware';
import TenantService from '../services/tenant.service';
import { logger } from '../utils/logger';

const router = Router();

// Apply authentication middleware to all routes
router.use(authenticate);

/**
 * @route   GET /api/tenants
 * @desc    Get all tenants (admin only)
 * @access  Private/Admin
 */
router.get(
  '/',
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const tenants = await TenantService.getAllTenants();
    res.json({
      success: true,
      count: tenants.length,
      data: tenants,
    });
  })
);

/**
 * @route   POST /api/tenants
 * @desc    Create a new tenant
 * @access  Private
 */
router.post(
  '/',
  [
    body('name', 'Name is required').not().isEmpty().trim(),
    body('domain', 'Domain is required')
      .notEmpty()
      .matches(/^[a-z0-9]+(?:[.\-][a-z0-9]+)*$/, 'i')
      .withMessage('Domain can only contain letters, numbers, dots, and hyphens')
      .trim()
      .toLowerCase(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { name, domain } = req.body;
    const userId = req.user.id;

    const tenant = await TenantService.createTenant(name, domain, userId);

    res.status(201).json({
      success: true,
      data: tenant,
    });
  })
);

/**
 * @route   GET /api/tenants/:id
 * @desc    Get tenant by ID
 * @access  Private
 */
router.get(
  '/:id',
  [
    param('id', 'Tenant ID is required')
      .notEmpty()
      .isMongoId()
      .withMessage('Invalid tenant ID'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const tenant = await TenantService.getTenantById(req.params.id);
    
    // Check if user has access to this tenant
    if (req.user.role !== 'admin' && tenant.createdBy.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this tenant',
      });
    }

    res.json({
      success: true,
      data: tenant,
    });
  })
);

/**
 * @route   PUT /api/tenants/:id
 * @desc    Update tenant
 * @access  Private
 */
router.put(
  '/:id',
  [
    param('id', 'Tenant ID is required')
      .notEmpty()
      .isMongoId()
      .withMessage('Invalid tenant ID'),
    body('name', 'Name is required').optional().not().isEmpty().trim(),
    body('domain')
      .optional()
      .matches(/^[a-z0-9]+(?:[.\-][a-z0-9]+)*$/, 'i')
      .withMessage('Domain can only contain letters, numbers, dots, and hyphens')
      .trim()
      .toLowerCase(),
    body('isActive').optional().isBoolean(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updateData = req.body;
    
    // Check if user has access to this tenant
    const tenant = await TenantService.getTenantById(id);
    if (req.user.role !== 'admin' && tenant.createdBy.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this tenant',
      });
    }

    const updatedTenant = await TenantService.updateTenant(id, updateData);
    
    res.json({
      success: true,
      data: updatedTenant,
    });
  })
);

/**
 * @route   DELETE /api/tenants/:id
 * @desc    Delete tenant (soft delete)
 * @access  Private
 */
router.delete(
  '/:id',
  [
    param('id', 'Tenant ID is required')
      .notEmpty()
      .isMongoId()
      .withMessage('Invalid tenant ID'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    // Check if user has access to this tenant
    const tenant = await TenantService.getTenantById(id);
    if (req.user.role !== 'admin' && tenant.createdBy.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this tenant',
      });
    }

    await TenantService.deleteTenant(id);
    
    res.json({
      success: true,
      message: 'Tenant deleted successfully',
    });
  })
);

/**
 * @route   POST /api/tenants/:id/shopify/connect
 * @desc    Connect a Shopify store to a tenant
 * @access  Private
 */
router.post(
  '/:id/shopify/connect',
  [
    param('id', 'Tenant ID is required')
      .notEmpty()
      .isMongoId()
      .withMessage('Invalid tenant ID'),
    body('shop', 'Shop domain is required').notEmpty().trim(),
    body('accessToken', 'Access token is required').notEmpty().trim(),
    body('scopes', 'Scopes are required').isArray().notEmpty(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { shop, accessToken, scopes } = req.body;
    
    // Check if user has access to this tenant
    const tenant = await TenantService.getTenantById(id);
    if (req.user.role !== 'admin' && tenant.createdBy.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to modify this tenant',
      });
    }

    const store = await TenantService.connectShopifyStore(id, shop, accessToken, scopes);
    
    res.status(201).json({
      success: true,
      data: store,
    });
  })
);

/**
 * @route   DELETE /api/tenants/:id/shopify/disconnect/:storeId
 * @desc    Disconnect a Shopify store from a tenant
 * @access  Private
 */
router.delete(
  '/:id/shopify/disconnect/:storeId',
  [
    param('id', 'Tenant ID is required')
      .notEmpty()
      .isMongoId()
      .withMessage('Invalid tenant ID'),
    param('storeId', 'Store ID is required')
      .notEmpty()
      .isMongoId()
      .withMessage('Invalid store ID'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { id, storeId } = req.params;
    
    // Check if user has access to this tenant
    const tenant = await TenantService.getTenantById(id);
    if (req.user.role !== 'admin' && tenant.createdBy.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to modify this tenant',
      });
    }

    await TenantService.disconnectShopifyStore(id, storeId);
    
    res.json({
      success: true,
      message: 'Shopify store disconnected successfully',
    });
  })
);

export default router;
