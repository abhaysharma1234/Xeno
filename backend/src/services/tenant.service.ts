import { Tenant, IShopifyStore } from '../models';
import { logger } from '../utils/logger';
import { ShopifyService } from './shopify.service';

/**
 * Service for managing tenants in the application
 */
class TenantService {
  /**
   * Create a new tenant
   */
  public static async createTenant(name: string, domain: string, userId: string) {
    try {
      // Check if domain is already taken
      const existingTenant = await Tenant.findOne({ domain });
      if (existingTenant) {
        throw new Error('Domain is already in use');
      }

      // Create new tenant
      const tenant = new Tenant({
        name,
        domain,
        createdBy: userId,
      });

      await tenant.save();

      logger.info('Tenant created successfully', { tenantId: tenant._id });
      return tenant;
    } catch (error) {
      logger.error('Failed to create tenant', { error });
      throw error;
    }
  }

  /**
   * Get tenant by ID
   */
  public static async getTenantById(tenantId: string) {
    try {
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) {
        throw new Error('Tenant not found');
      }
      return tenant;
    } catch (error) {
      logger.error('Failed to get tenant by ID', { tenantId, error });
      throw error;
    }
  }

  /**
   * Update tenant
   */
  public static async updateTenant(tenantId: string, updateData: Partial<typeof Tenant>) {
    try {
      const tenant = await Tenant.findByIdAndUpdate(
        tenantId,
        { $set: updateData },
        { new: true, runValidators: true }
      );

      if (!tenant) {
        throw new Error('Tenant not found');
      }

      logger.info('Tenant updated successfully', { tenantId });
      return tenant;
    } catch (error) {
      logger.error('Failed to update tenant', { tenantId, error });
      throw error;
    }
  }

  /**
   * Delete tenant
   */
  public static async deleteTenant(tenantId: string) {
    try {
      const tenant = await Tenant.findById(tenantId);
      if (!tenant) {
        throw new Error('Tenant not found');
      }

      // Soft delete by marking as inactive
      tenant.isActive = false;
      await tenant.save();

      logger.info('Tenant marked as inactive', { tenantId });
      return tenant;
    } catch (error) {
      logger.error('Failed to delete tenant', { tenantId, error });
      throw error;
    }
  }

  /**
   * Connect a Shopify store to a tenant
   */
  public static async connectShopifyStore(
    tenantId: string,
    shop: string,
    accessToken: string,
    scopes: string[]
  ) {
    try {
      // Check if store is already connected
      const existingStore = await IShopifyStore.findOne({ shop });
      if (existingStore) {
        throw new Error('Shopify store is already connected');
      }

      // Create new store connection
      const store = new IShopifyStore({
        tenantId,
        shop,
        accessToken,
        scopes,
      });

      await store.save();

      // Register webhooks for the store
      await ShopifyService.registerWebhooks(shop, accessToken);

      // Initial data sync
      await ShopifyService.syncStoreData(shop, accessToken);

      logger.info('Shopify store connected successfully', { tenantId, shop });
      return store;
    } catch (error) {
      logger.error('Failed to connect Shopify store', { tenantId, shop, error });
      throw error;
    }
  }

  /**
   * Disconnect a Shopify store from a tenant
   */
  public static async disconnectShopifyStore(tenantId: string, storeId: string) {
    try {
      const store = await IShopifyStore.findOneAndDelete({
        _id: storeId,
        tenantId,
      });

      if (!store) {
        throw new Error('Store not found or access denied');
      }

      logger.info('Shopify store disconnected', { tenantId, storeId });
      return store;
    } catch (error) {
      logger.error('Failed to disconnect Shopify store', { tenantId, storeId, error });
      throw error;
    }
  }

  /**
   * Get all stores for a tenant
   */
  public static async getTenantStores(tenantId: string) {
    try {
      return await IShopifyStore.find({ tenantId, isActive: true });
    } catch (error) {
      logger.error('Failed to get tenant stores', { tenantId, error });
      throw error;
    }
  }

  /**
   * Get tenant by domain
   */
  public static async getTenantByDomain(domain: string) {
    try {
      return await Tenant.findOne({ domain, isActive: true });
    } catch (error) {
      logger.error('Failed to get tenant by domain', { domain, error });
      throw error;
    }
  }

  /**
   * Get tenant by Shopify shop domain
   */
  public static async getTenantByShopDomain(shop: string) {
    try {
      const store = await IShopifyStore.findOne({ shop, isActive: true });
      if (!store) return null;
      
      return await this.getTenantById(store.tenantId.toString());
    } catch (error) {
      logger.error('Failed to get tenant by shop domain', { shop, error });
      throw error;
    }
  }
}

export default TenantService;
