import { Router } from 'express';
import { query, param } from 'express-validator';
import { validate, asyncHandler } from '../middleware';
import { authenticate, authorize } from '../middleware/auth.middleware';
import ShopifyService from '../services/shopify.service';
import TenantService from '../services/tenant.service';
import { logger } from '../utils/logger';
import config from '../config';

const router = Router();

/**
 * @route   GET /api/shopify/auth
 * @desc    Initiate Shopify OAuth flow
 * @access  Public
 */
router.get(
  '/auth',
  [
    query('shop', 'Shop parameter is required')
      .notEmpty()
      .isString()
      .matches(/^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/, 'i')
      .withMessage('Invalid shop domain'),
    query('hmac').optional().isString(),
    query('timestamp').optional().isNumeric(),
    query('code').optional().isString(),
    query('state').optional().isString(),
    query('host').optional().isString(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { shop, hmac, code, state, host } = req.query as {
      shop: string;
      hmac?: string;
      code?: string;
      state?: string;
      host?: string;
    };

    // If we have a code, we're in the OAuth callback
    if (code) {
      try {
        // Get access token
        const { access_token, scope } = await ShopifyService.getAccessToken({
          shop,
          code: code as string,
          hmac: hmac as string,
          host: host as string,
        });

        // In a real app, you would associate this store with a tenant
        // For now, we'll just return the access token
        return res.json({
          success: true,
          data: {
            accessToken: access_token,
            scopes: scope.split(','),
          },
        });
      } catch (error) {
        logger.error('Failed to complete OAuth', { error, shop });
        return res.status(400).json({
          success: false,
          message: 'Failed to complete OAuth',
        });
      }
    }

    // Otherwise, redirect to Shopify OAuth
    const authUrl = `https://${shop}/admin/oauth/authorize?client_id=${config.shopify.apiKey}&scope=${config.shopify.scopes.join(',')}&redirect_uri=${config.appUrl}/api/shopify/auth/callback&state=${state || ''}&grant_options[]=per-user`;
    
    res.redirect(authUrl);
  })
);

/**
 * @route   GET /api/shopify/auth/callback
 * @desc    Shopify OAuth callback
 * @access  Public
 */
router.get(
  '/auth/callback',
  [
    query('code', 'Authorization code is required').isString(),
    query('hmac', 'HMAC is required').isString(),
    query('shop', 'Shop parameter is required')
      .isString()
      .matches(/^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/, 'i'),
    query('state').optional().isString(),
    query('timestamp', 'Timestamp is required').isNumeric(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { code, hmac, shop, state } = req.query as {
      code: string;
      hmac: string;
      shop: string;
      state?: string;
    };

    try {
      // Get access token
      const { access_token, scope } = await ShopifyService.getAccessToken({
        shop,
        code,
        hmac,
      });

      // In a real app, you would:
      // 1. Find or create a tenant
      // 2. Associate the store with the tenant
      // 3. Register webhooks
      // 4. Perform initial data sync
      
      // For now, we'll just return a success message
      res.send(`
        <html>
          <head>
            <title>Successfully connected to ${shop}</title>
            <script>
              // Close the window if this is an embedded app
              if (window.opener) {
                window.opener.postMessage({
                  type: 'shopify-auth-complete',
                  payload: {
                    shop: '${shop}',
                    accessToken: '${access_token}',
                    scopes: '${scope}'.split(',')
                  }
                }, '*');
                window.close();
              }
            </script>
          </head>
          <body>
            <h1>Successfully connected to ${shop}</h1>
            <p>You can close this window and return to the app.</p>
          </body>
        </html>
      `);
    } catch (error) {
      logger.error('Failed to complete OAuth callback', { error, shop });
      res.status(400).send(`
        <html>
          <head><title>Error</title></head>
          <body>
            <h1>Failed to connect to ${shop}</h1>
            <p>${error.message}</p>
          </body>
        </html>
      `);
    }
  })
);

/**
 * @route   GET /api/shopify/stores
 * @desc    Get all connected stores for the current tenant
 * @access  Private
 */
router.get(
  '/stores',
  authenticate,
  authorize(['admin', 'user']),
  asyncHandler(async (req, res) => {
    const stores = await TenantService.getTenantStores(req.tenant.id);
    res.json({
      success: true,
      count: stores.length,
      data: stores,
    });
  })
);

/**
 * @route   POST /api/shopify/sync/:storeId
 * @desc    Manually trigger a data sync for a store
 * @access  Private
 */
router.post(
  '/sync/:storeId',
  [
    authenticate,
    authorize(['admin', 'user']),
    param('storeId', 'Store ID is required').isMongoId(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { storeId } = req.params;
    
    // Get store
    const store = await TenantService.getStoreById(storeId);
    
    // Check if user has access to this store
    if (store.tenantId.toString() !== req.tenant.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this store',
      });
    }

    // Trigger sync
    const result = await ShopifyService.syncStoreData(store.shop, store.accessToken);
    
    res.json({
      success: true,
      message: 'Sync completed successfully',
      data: result,
    });
  })
);

// Webhook handlers
const webhookRouter = Router();

/**
 * @route   POST /api/shopify/webhooks/orders/create
 * @desc    Handle order creation webhook
 * @access  Public (called by Shopify)
 */
webhookRouter.post(
  '/orders/create',
  asyncHandler(async (req, res) => {
    const hmac = req.get('X-Shopify-Hmac-Sha256');
    const shop = req.get('X-Shopify-Shop-Domain');
    const topic = req.get('X-Shopify-Topic');
    
    if (!hmac || !shop || !topic) {
      return res.status(400).json({
        success: false,
        message: 'Missing required headers',
      });
    }
    
    // Verify webhook
    const isVerified = ShopifyService.verifyWebhook(
      hmac,
      JSON.stringify(req.body),
      config.shopify.apiSecret
    );
    
    if (!isVerified) {
      return res.status(401).json({
        success: false,
        message: 'Invalid webhook signature',
      });
    }
    
    // Process the order
    const order = req.body;
    logger.info(`Received ${topic} webhook for order ${order.id} from ${shop}`);
    
    // In a real app, you would process the order here
    // For now, we'll just log it
    
    res.status(200).json({ success: true });
  })
);

// Mount webhook routes
router.use('/webhooks', webhookRouter);

export default router;
