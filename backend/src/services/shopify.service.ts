import { Shopify } from '@shopify/shopify-api';
import { Session } from '@shopify/shopify-api/dist/auth/session';
import { logger } from '../utils/logger';
import config from '../config';
import { ShopifyStore } from '../models';

// Initialize Shopify context
const shopify = new Shopify.Clients.Rest(
  config.shopify.hostName,
  config.shopify.accessToken
);

interface IShopifyAuthParams {
  shop: string;
  code: string;
  hmac?: string;
  timestamp?: string;
  state?: string;
  host?: string;
}

interface IShopifySession extends Session {
  shop: string;
  accessToken: string;
  isOnline: boolean;
}

/**
 * Service for handling Shopify API interactions
 */
class ShopifyService {
  /**
   * Verify Shopify webhook request
   */
  public static verifyWebhook(
    hmacHeader: string,
    rawBody: string | Buffer,
    webhookSecret: string
  ): boolean {
    return Shopify.Utils.validateHmac(hmacHeader, webhookSecret, rawBody);
  }

  /**
   * Get store access token using authorization code
   */
  public static async getAccessToken(params: IShopifyAuthParams): Promise<{
    access_token: string;
    scope: string;
  }> {
    try {
      const session = new Session(
        `offline_${params.shop}`,
        params.shop,
        '',
        false
      );

      const response = await Shopify.Auth.validateAuthCallback(
        session,
        params,
        { ...config.shopify, isOnline: false }
      );

      return {
        access_token: response.accessToken,
        scope: response.scope,
      };
    } catch (error) {
      logger.error('Failed to get access token', { error });
      throw new Error('Failed to authenticate with Shopify');
    }
  }

  /**
   * Register webhooks for a store
   */
  public static async registerWebhooks(shop: string, accessToken: string): Promise<void> {
    const webhooks = [
      {
        topic: 'CUSTOMERS_CREATE',
        address: `${config.appUrl}/api/webhooks/customers/create`,
      },
      {
        topic: 'CUSTOMERS_UPDATE',
        address: `${config.appUrl}/api/webhooks/customers/update`,
      },
      {
        topic: 'PRODUCTS_CREATE',
        address: `${config.appUrl}/api/webhooks/products/create`,
      },
      {
        topic: 'PRODUCTS_UPDATE',
        address: `${config.appUrl}/api/webhooks/products/update`,
      },
      {
        topic: 'ORDERS_CREATE',
        address: `${config.appUrl}/api/webhooks/orders/create`,
      },
      {
        topic: 'ORDERS_UPDATED',
        address: `${config.appUrl}/api/webhooks/orders/update`,
      },
      {
        topic: 'APP_UNINSTALLED',
        address: `${config.appUrl}/api/webhooks/app/uninstalled`,
      },
    ];

    try {
      const client = new Shopify.Clients.Rest(shop, accessToken);
      
      // Get existing webhooks
      const { body: { webhooks: existingWebhooks } } = await client.get({
        path: 'webhooks',
      });

      // Register new webhooks
      for (const webhook of webhooks) {
        const webhookExists = existingWebhooks.some(
          (wh: any) => wh.topic === webhook.topic
        );

        if (!webhookExists) {
          await client.post({
            path: 'webhooks',
            data: {
              webhook: {
                topic: webhook.topic,
                address: webhook.address,
                format: 'json',
              },
            },
          });
        }
      }

      logger.info('Webhooks registered successfully', { shop });
    } catch (error) {
      logger.error('Failed to register webhooks', { error, shop });
      throw new Error('Failed to register webhooks');
    }
  }

  /**
   * Fetch all customers from a Shopify store
   */
  public static async fetchCustomers(shop: string, accessToken: string): Promise<any[]> {
    try {
      const client = new Shopify.Clients.Rest(shop, accessToken);
      let allCustomers: any[] = [];
      let nextPageUrl = 'customers.json?limit=250';

      do {
        const { body, link } = await client.get({
          path: nextPageUrl,
        });

        if (body.customers) {
          allCustomers = [...allCustomers, ...body.customers];
        }

        nextPageUrl = link?.next?.url ? link.next.url.replace(/^https?:\/\/[^/]+/, '') : '';
      } while (nextPageUrl);

      return allCustomers;
    } catch (error) {
      logger.error('Failed to fetch customers', { error, shop });
      throw new Error('Failed to fetch customers');
    }
  }

  /**
   * Fetch all products from a Shopify store
   */
  public static async fetchProducts(shop: string, accessToken: string): Promise<any[]> {
    try {
      const client = new Shopify.Clients.Rest(shop, accessToken);
      let allProducts: any[] = [];
      let nextPageUrl = 'products.json?limit=250';

      do {
        const { body, link } = await client.get({
          path: nextPageUrl,
        });

        if (body.products) {
          allProducts = [...allProducts, ...body.products];
        }

        nextPageUrl = link?.next?.url ? link.next.url.replace(/^https?:\/\/[^/]+/, '') : '';
      } while (nextPageUrl);

      return allProducts;
    } catch (error) {
      logger.error('Failed to fetch products', { error, shop });
      throw new Error('Failed to fetch products');
    }
  }

  /**
   * Fetch all orders from a Shopify store
   */
  public static async fetchOrders(shop: string, accessToken: string): Promise<any[]> {
    try {
      const client = new Shopify.Clients.Rest(shop, accessToken);
      let allOrders: any[] = [];
      let nextPageUrl = 'orders.json?status=any&limit=250';

      do {
        const { body, link } = await client.get({
          path: nextPageUrl,
        });

        if (body.orders) {
          allOrders = [...allOrders, ...body.orders];
        }

        nextPageUrl = link?.next?.url ? link.next.url.replace(/^https?:\/\/[^/]+/, '') : '';
      } while (nextPageUrl);

      return allOrders;
    } catch (error) {
      logger.error('Failed to fetch orders', { error, shop });
      throw new Error('Failed to fetch orders');
    }
  }

  /**
   * Sync all data from a Shopify store
   */
  public static async syncStoreData(shop: string, accessToken: string): Promise<{
    customers: number;
    products: number;
    orders: number;
  }> {
    try {
      const [customers, products, orders] = await Promise.all([
        this.fetchCustomers(shop, accessToken),
        this.fetchProducts(shop, accessToken),
        this.fetchOrders(shop, accessToken),
      ]);

      // Here you would typically save this data to your database
      // For example:
      // await saveCustomersToDatabase(customers);
      // await saveProductsToDatabase(products);
      // await saveOrdersToDatabase(orders);

      // Update last synced timestamp
      await ShopifyStore.findOneAndUpdate(
        { shop },
        { lastSyncedAt: new Date() },
        { new: true }
      );

      logger.info('Store data synced successfully', {
        shop,
        customers: customers.length,
        products: products.length,
        orders: orders.length,
      });

      return {
        customers: customers.length,
        products: products.length,
        orders: orders.length,
      };
    } catch (error) {
      logger.error('Failed to sync store data', { error, shop });
      throw new Error('Failed to sync store data');
    }
  }
}

export default ShopifyService;
