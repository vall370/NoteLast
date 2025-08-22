import { prisma } from '../config/database';
import { CacheService } from '../config/redis';
import { config } from '../config/environment';
import { logWithContext, logger } from '../utils/logger';
import { AppError } from '../utils/errors';
import crypto from 'crypto';

export interface SubscriptionStatus {
  isSubscribed: boolean;
  subscriptionType?: string;
  subscriptionId?: string;
  subscriptionExpires?: Date;
  revenueCatUserId?: string;
  entitlements: string[];
  features: {
    maxNotesPerNotebook: number;
    maxFileUploadSize: number;
    maxStorageSize: number;
    allowsSharing: boolean;
    allowsAdvancedSearch: boolean;
    allowsExport: boolean;
    allowsVoiceNotes: boolean;
    allowsHandwriting: boolean;
    allowsOfflineAccess: boolean;
    allowsCollaboration: boolean;
  };
}

export interface RevenueCatWebhookPayload {
  event_type: string;
  app_user_id: string;
  product_id: string;
  period_type: string;
  purchased_at_ms: number;
  expiration_at_ms?: number;
  original_app_user_id: string;
  price?: number;
  currency?: string;
  store?: string;
  is_family_shared?: boolean;
  cancel_reason?: string;
  cancellation_reason?: string;
}

class SubscriptionService {
  private cache: CacheService;

  constructor() {
    this.cache = CacheService.getInstance();
  }

  // Get user's subscription status
  async getUserSubscription(userId: string): Promise<SubscriptionStatus> {
    // Try to get from cache first
    const cacheKey = `subscription:${userId}`;
    const cached = await this.cache.getObject<SubscriptionStatus>(cacheKey);
    if (cached) {
      return cached;
    }

    // Get from database
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        isSubscribed: true,
        subscriptionType: true,
        subscriptionId: true,
        subscriptionExpires: true,
        revenueCatUserId: true,
      }
    });

    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Check if subscription is expired
    const isExpired = user.subscriptionExpires && user.subscriptionExpires < new Date();
    if (isExpired && user.isSubscribed) {
      // Update user to unsubscribed
      await prisma.user.update({
        where: { id: userId },
        data: { isSubscribed: false }
      });
      user.isSubscribed = false;
    }

    const subscriptionStatus: SubscriptionStatus = {
      isSubscribed: user.isSubscribed,
      subscriptionType: user.subscriptionType || undefined,
      subscriptionId: user.subscriptionId || undefined,
      subscriptionExpires: user.subscriptionExpires || undefined,
      revenueCatUserId: user.revenueCatUserId || undefined,
      entitlements: this.getEntitlements(user.subscriptionType),
      features: this.getFeatures(user.subscriptionType, user.isSubscribed),
    };

    // Cache for 5 minutes
    await this.cache.setObject(cacheKey, subscriptionStatus, 300);

    return subscriptionStatus;
  }

  // Update user subscription from RevenueCat webhook
  async updateSubscriptionFromWebhook(payload: RevenueCatWebhookPayload): Promise<void> {
    const userId = payload.app_user_id;
    
    logWithContext.info('Processing RevenueCat webhook', {
      eventType: payload.event_type,
      userId,
      productId: payload.product_id,
    });

    try {
      const user = await prisma.user.findFirst({
        where: { 
          OR: [
            { id: userId },
            { revenueCatUserId: userId },
            { revenueCatUserId: payload.original_app_user_id },
          ]
        }
      });

      if (!user) {
        logger.warn(`User not found for RevenueCat webhook: ${userId}`);
        return;
      }

      switch (payload.event_type) {
        case 'INITIAL_PURCHASE':
        case 'RENEWAL':
        case 'PRODUCT_CHANGE':
          await this.activateSubscription(user.id, payload);
          break;
        
        case 'CANCELLATION':
        case 'EXPIRATION':
        case 'BILLING_ISSUE':
          await this.deactivateSubscription(user.id, payload);
          break;
        
        case 'UNCANCELLATION':
          await this.reactivateSubscription(user.id, payload);
          break;
        
        default:
          logger.warn(`Unknown RevenueCat event type: ${payload.event_type}`);
      }

      // Clear cache
      await this.cache.del(`subscription:${user.id}`);

      logWithContext.userAction(
        user.id,
        `subscription_${payload.event_type.toLowerCase()}`,
        'subscription',
        payload.product_id,
        { 
          eventType: payload.event_type,
          productId: payload.product_id,
          store: payload.store,
        }
      );

    } catch (error) {
      logger.error('Failed to process RevenueCat webhook', error, {
        eventType: payload.event_type,
        userId,
        payload,
      });
      throw error;
    }
  }

  private async activateSubscription(userId: string, payload: RevenueCatWebhookPayload): Promise<void> {
    const subscriptionType = this.mapProductIdToType(payload.product_id);
    const expiresAt = payload.expiration_at_ms ? new Date(payload.expiration_at_ms) : null;

    await prisma.user.update({
      where: { id: userId },
      data: {
        isSubscribed: true,
        subscriptionType,
        subscriptionId: payload.product_id,
        subscriptionExpires: expiresAt,
        revenueCatUserId: payload.app_user_id,
      }
    });

    logWithContext.info(`Subscription activated for user ${userId}`, {
      subscriptionType,
      productId: payload.product_id,
      expiresAt,
    });
  }

  private async deactivateSubscription(userId: string, payload: RevenueCatWebhookPayload): Promise<void> {
    const updateData: any = {
      isSubscribed: false,
    };

    // Keep subscription info for grace period or potential reactivation
    if (payload.event_type === 'EXPIRATION') {
      updateData.subscriptionExpires = new Date();
    }

    await prisma.user.update({
      where: { id: userId },
      data: updateData
    });

    logWithContext.info(`Subscription deactivated for user ${userId}`, {
      reason: payload.event_type,
      productId: payload.product_id,
    });
  }

  private async reactivateSubscription(userId: string, payload: RevenueCatWebhookPayload): Promise<void> {
    const expiresAt = payload.expiration_at_ms ? new Date(payload.expiration_at_ms) : null;

    await prisma.user.update({
      where: { id: userId },
      data: {
        isSubscribed: true,
        subscriptionExpires: expiresAt,
      }
    });

    logWithContext.info(`Subscription reactivated for user ${userId}`, {
      productId: payload.product_id,
      expiresAt,
    });
  }

  private mapProductIdToType(productId: string): string {
    // Map RevenueCat product IDs to subscription types
    const productMap: Record<string, string> = {
      'premium_monthly': 'premium',
      'premium_yearly': 'premium',
      'pro_monthly': 'pro',
      'pro_yearly': 'pro',
      'team_monthly': 'team',
      'team_yearly': 'team',
    };

    return productMap[productId] || 'premium';
  }

  private getEntitlements(subscriptionType?: string | null): string[] {
    if (!subscriptionType) {
      return ['free_tier'];
    }

    const entitlements: Record<string, string[]> = {
      premium: [
        'unlimited_notes',
        'file_uploads',
        'voice_notes',
        'advanced_search',
        'export_features',
        'offline_access',
      ],
      pro: [
        'unlimited_notes',
        'file_uploads',
        'voice_notes',
        'advanced_search',
        'export_features',
        'offline_access',
        'sharing',
        'collaboration',
        'handwriting_recognition',
        'large_file_uploads',
      ],
      team: [
        'unlimited_notes',
        'file_uploads',
        'voice_notes',
        'advanced_search',
        'export_features',
        'offline_access',
        'sharing',
        'collaboration',
        'handwriting_recognition',
        'large_file_uploads',
        'team_management',
        'advanced_analytics',
      ],
    };

    return entitlements[subscriptionType] || ['free_tier'];
  }

  private getFeatures(subscriptionType?: string | null, isSubscribed: boolean = false): SubscriptionStatus['features'] {
    if (!isSubscribed || !subscriptionType) {
      return {
        maxNotesPerNotebook: 100,
        maxFileUploadSize: 5 * 1024 * 1024, // 5MB
        maxStorageSize: 100 * 1024 * 1024, // 100MB
        allowsSharing: false,
        allowsAdvancedSearch: false,
        allowsExport: false,
        allowsVoiceNotes: false,
        allowsHandwriting: false,
        allowsOfflineAccess: true,
        allowsCollaboration: false,
      };
    }

    const features: Record<string, SubscriptionStatus['features']> = {
      premium: {
        maxNotesPerNotebook: 1000,
        maxFileUploadSize: 25 * 1024 * 1024, // 25MB
        maxStorageSize: 1024 * 1024 * 1024, // 1GB
        allowsSharing: false,
        allowsAdvancedSearch: true,
        allowsExport: true,
        allowsVoiceNotes: true,
        allowsHandwriting: false,
        allowsOfflineAccess: true,
        allowsCollaboration: false,
      },
      pro: {
        maxNotesPerNotebook: -1, // Unlimited
        maxFileUploadSize: 100 * 1024 * 1024, // 100MB
        maxStorageSize: 10 * 1024 * 1024 * 1024, // 10GB
        allowsSharing: true,
        allowsAdvancedSearch: true,
        allowsExport: true,
        allowsVoiceNotes: true,
        allowsHandwriting: true,
        allowsOfflineAccess: true,
        allowsCollaboration: true,
      },
      team: {
        maxNotesPerNotebook: -1, // Unlimited
        maxFileUploadSize: 500 * 1024 * 1024, // 500MB
        maxStorageSize: 100 * 1024 * 1024 * 1024, // 100GB
        allowsSharing: true,
        allowsAdvancedSearch: true,
        allowsExport: true,
        allowsVoiceNotes: true,
        allowsHandwriting: true,
        allowsOfflineAccess: true,
        allowsCollaboration: true,
      },
    };

    return features[subscriptionType] || features.premium;
  }

  // Verify RevenueCat webhook signature
  verifyWebhookSignature(payload: string, signature: string): boolean {
    if (!config.revenueCat.webhookSecret) {
      logger.warn('RevenueCat webhook secret not configured');
      return false;
    }

    const expectedSignature = crypto
      .createHmac('sha256', config.revenueCat.webhookSecret)
      .update(payload)
      .digest('hex');

    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  }

  // Check if user has a specific entitlement
  async hasEntitlement(userId: string, entitlement: string): Promise<boolean> {
    const subscription = await this.getUserSubscription(userId);
    return subscription.entitlements.includes(entitlement);
  }

  // Check if user can perform an action based on their subscription
  async canPerformAction(
    userId: string, 
    action: 'upload_file' | 'share_item' | 'use_voice_notes' | 'use_handwriting' | 'export_data' | 'collaborate',
    context?: any
  ): Promise<{ allowed: boolean; reason?: string }> {
    const subscription = await this.getUserSubscription(userId);

    switch (action) {
      case 'upload_file':
        if (context?.fileSize && context.fileSize > subscription.features.maxFileUploadSize) {
          return {
            allowed: false,
            reason: `File size exceeds limit of ${subscription.features.maxFileUploadSize} bytes`
          };
        }
        return { allowed: true };

      case 'share_item':
        return {
          allowed: subscription.features.allowsSharing,
          reason: subscription.features.allowsSharing ? undefined : 'Sharing requires a Pro or Team subscription'
        };

      case 'use_voice_notes':
        return {
          allowed: subscription.features.allowsVoiceNotes,
          reason: subscription.features.allowsVoiceNotes ? undefined : 'Voice notes require a Premium subscription or higher'
        };

      case 'use_handwriting':
        return {
          allowed: subscription.features.allowsHandwriting,
          reason: subscription.features.allowsHandwriting ? undefined : 'Handwriting recognition requires a Pro or Team subscription'
        };

      case 'export_data':
        return {
          allowed: subscription.features.allowsExport,
          reason: subscription.features.allowsExport ? undefined : 'Data export requires a Premium subscription or higher'
        };

      case 'collaborate':
        return {
          allowed: subscription.features.allowsCollaboration,
          reason: subscription.features.allowsCollaboration ? undefined : 'Collaboration requires a Pro or Team subscription'
        };

      default:
        return { allowed: true };
    }
  }

  // Get subscription statistics for admin
  async getSubscriptionStats(): Promise<any> {
    const stats = await prisma.user.groupBy({
      by: ['subscriptionType', 'isSubscribed'],
      _count: {
        id: true,
      },
    });

    const totalUsers = await prisma.user.count();
    const subscribedUsers = await prisma.user.count({
      where: { isSubscribed: true }
    });

    const conversionRate = totalUsers > 0 ? (subscribedUsers / totalUsers * 100).toFixed(2) : '0.00';

    return {
      totalUsers,
      subscribedUsers,
      freeUsers: totalUsers - subscribedUsers,
      conversionRate: parseFloat(conversionRate),
      subscriptionBreakdown: stats.map(stat => ({
        type: stat.subscriptionType || 'free',
        isActive: stat.isSubscribed,
        count: stat._count.id,
      })),
    };
  }
}

export const subscriptionService = new SubscriptionService();