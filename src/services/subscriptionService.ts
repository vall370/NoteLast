import { Platform } from 'react-native';
import Purchases, {
  PurchasesOffering,
  PurchasesPackage,
  CustomerInfo,
  PurchasesError,
  PURCHASE_TYPE,
  PRORATION_MODE,
} from 'react-native-purchases';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface SubscriptionPlan {
  identifier: string;
  packageType: string;
  product: {
    identifier: string;
    description: string;
    title: string;
    price: number;
    priceString: string;
    currencyCode: string;
    introPrice?: {
      price: number;
      priceString: string;
      period: string;
      cycles: number;
      periodUnit: string;
      periodNumberOfUnits: number;
    };
  };
  offeringIdentifier: string;
}

export interface SubscriptionStatus {
  isActive: boolean;
  isPremium: boolean;
  planType: 'free' | 'monthly' | 'lifetime';
  expiresDate?: string;
  originalPurchaseDate?: string;
  productIdentifier?: string;
  willRenew: boolean;
  isInTrialPeriod: boolean;
  trialExpiresDate?: string;
}

export interface PremiumFeatures {
  // Core Features
  unlimitedNotes: boolean;
  unlimitedNotebooks: boolean;
  unlimitedTags: boolean;
  
  // Advanced Note-Taking
  handwritingRecognition: boolean;
  voiceToText: boolean;
  drawingTools: boolean;
  advancedEditor: boolean;
  
  // Productivity Features
  webClipping: boolean;
  documentScanning: boolean;
  pdfAnnotation: boolean;
  mindMapping: boolean;
  
  // Collaboration
  noteSharing: boolean;
  realTimeCollaboration: boolean;
  teamWorkspaces: boolean;
  
  // Storage & Sync
  unlimitedCloudStorage: boolean;
  offlineAccess: boolean;
  prioritySync: boolean;
  
  // Export & Backup
  advancedExport: boolean;
  automaticBackup: boolean;
  
  // Customization
  customThemes: boolean;
  advancedSearch: boolean;
  
  // Support
  prioritySupport: boolean;
}

class SubscriptionService {
  private static instance: SubscriptionService;
  private isInitialized = false;
  private currentOffering: PurchasesOffering | null = null;
  private customerInfo: CustomerInfo | null = null;

  // RevenueCat configuration
  private readonly API_KEY_IOS = 'appl_your_ios_api_key_here';
  private readonly API_KEY_ANDROID = 'goog_your_android_api_key_here';
  
  // Product identifiers - configure these in RevenueCat dashboard
  private readonly PRODUCT_IDS = {
    monthly: 'evernote_clone_monthly',
    lifetime: 'evernote_clone_lifetime',
  };

  private readonly ENTITLEMENT_ID = 'premium';

  private constructor() {}

  public static getInstance(): SubscriptionService {
    if (!SubscriptionService.instance) {
      SubscriptionService.instance = new SubscriptionService();
    }
    return SubscriptionService.instance;
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Configure RevenueCat
      await Purchases.configure({
        apiKey: Platform.OS === 'ios' ? this.API_KEY_IOS : this.API_KEY_ANDROID,
        appUserID: await this.getUserId(),
        observerMode: false,
        userDefaultsSuiteName: 'EvernoteClone',
        useAmazonSandbox: __DEV__,
      });

      // Set up debug mode in development
      if (__DEV__) {
        await Purchases.setLogLevel(Purchases.LOG_LEVEL.DEBUG);
      }

      // Load initial customer info
      await this.refreshCustomerInfo();
      await this.loadOfferings();

      this.isInitialized = true;
      console.log('✅ RevenueCat initialized successfully');
    } catch (error) {
      console.error('❌ RevenueCat initialization failed:', error);
      throw error;
    }
  }

  private async getUserId(): Promise<string> {
    let userId = await AsyncStorage.getItem('user_id');
    if (!userId) {
      userId = `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      await AsyncStorage.setItem('user_id', userId);
    }
    return userId;
  }

  async refreshCustomerInfo(): Promise<CustomerInfo> {
    try {
      this.customerInfo = await Purchases.getCustomerInfo();
      return this.customerInfo;
    } catch (error) {
      console.error('Failed to refresh customer info:', error);
      throw error;
    }
  }

  async loadOfferings(): Promise<PurchasesOffering | null> {
    try {
      const offerings = await Purchases.getOfferings();
      this.currentOffering = offerings.current;
      
      if (!this.currentOffering) {
        console.warn('No current offering found');
        return null;
      }

      console.log('✅ Loaded offerings:', this.currentOffering.identifier);
      return this.currentOffering;
    } catch (error) {
      console.error('Failed to load offerings:', error);
      throw error;
    }
  }

  getAvailablePlans(): SubscriptionPlan[] {
    if (!this.currentOffering) return [];

    const plans: SubscriptionPlan[] = [];

    // Monthly plan
    const monthlyPackage = this.currentOffering.monthly;
    if (monthlyPackage) {
      plans.push({
        identifier: monthlyPackage.identifier,
        packageType: 'monthly',
        product: monthlyPackage.product,
        offeringIdentifier: this.currentOffering.identifier,
      });
    }

    // Lifetime plan
    const lifetimePackage = this.currentOffering.lifetime;
    if (lifetimePackage) {
      plans.push({
        identifier: lifetimePackage.identifier,
        packageType: 'lifetime',
        product: lifetimePackage.product,
        offeringIdentifier: this.currentOffering.identifier,
      });
    }

    // Add other packages if available
    Object.values(this.currentOffering.availablePackages).forEach(pkg => {
      if (!plans.find(p => p.identifier === pkg.identifier)) {
        plans.push({
          identifier: pkg.identifier,
          packageType: pkg.packageType,
          product: pkg.product,
          offeringIdentifier: this.currentOffering!.identifier,
        });
      }
    });

    return plans;
  }

  async purchasePlan(plan: SubscriptionPlan): Promise<{
    customerInfo: CustomerInfo;
    productIdentifier: string;
  }> {
    try {
      console.log(`🛒 Purchasing plan: ${plan.packageType}`);
      
      const purchasePackage = this.currentOffering?.availablePackages.find(
        pkg => pkg.identifier === plan.identifier
      );

      if (!purchasePackage) {
        throw new Error('Package not found');
      }

      const { customerInfo, productIdentifier } = await Purchases.purchasePackage(purchasePackage);
      
      this.customerInfo = customerInfo;
      
      console.log('✅ Purchase successful:', productIdentifier);
      
      // Track purchase event
      await this.trackPurchaseEvent(plan, customerInfo);
      
      return { customerInfo, productIdentifier };
    } catch (error) {
      console.error('❌ Purchase failed:', error);
      
      if (error instanceof PurchasesError) {
        switch (error.code) {
          case Purchases.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED:
            throw new Error('Purchase was cancelled');
          case Purchases.PURCHASES_ERROR_CODE.STORE_PROBLEM:
            throw new Error('Store problem occurred');
          case Purchases.PURCHASES_ERROR_CODE.PURCHASE_NOT_ALLOWED:
            throw new Error('Purchase not allowed');
          case Purchases.PURCHASES_ERROR_CODE.PAYMENT_PENDING:
            throw new Error('Payment is pending');
          default:
            throw new Error(`Purchase failed: ${error.message}`);
        }
      }
      
      throw error;
    }
  }

  async restorePurchases(): Promise<CustomerInfo> {
    try {
      console.log('🔄 Restoring purchases...');
      
      const customerInfo = await Purchases.restorePurchases();
      this.customerInfo = customerInfo;
      
      console.log('✅ Purchases restored successfully');
      return customerInfo;
    } catch (error) {
      console.error('❌ Failed to restore purchases:', error);
      throw new Error('Failed to restore purchases. Please try again.');
    }
  }

  getSubscriptionStatus(): SubscriptionStatus {
    if (!this.customerInfo) {
      return {
        isActive: false,
        isPremium: false,
        planType: 'free',
        willRenew: false,
        isInTrialPeriod: false,
      };
    }

    const entitlementInfo = this.customerInfo.entitlements.active[this.ENTITLEMENT_ID];
    
    if (!entitlementInfo) {
      return {
        isActive: false,
        isPremium: false,
        planType: 'free',
        willRenew: false,
        isInTrialPeriod: false,
      };
    }

    const isLifetime = entitlementInfo.store === 'promotional' || 
                      entitlementInfo.productIdentifier.includes('lifetime');
    
    const planType = isLifetime ? 'lifetime' : 'monthly';

    return {
      isActive: true,
      isPremium: true,
      planType,
      expiresDate: entitlementInfo.expirationDate,
      originalPurchaseDate: entitlementInfo.originalPurchaseDate,
      productIdentifier: entitlementInfo.productIdentifier,
      willRenew: entitlementInfo.willRenew,
      isInTrialPeriod: entitlementInfo.isInTrialPeriod,
      trialExpiresDate: entitlementInfo.isInTrialPeriod ? entitlementInfo.expirationDate : undefined,
    };
  }

  getPremiumFeatures(): PremiumFeatures {
    const subscriptionStatus = this.getSubscriptionStatus();
    
    if (!subscriptionStatus.isPremium) {
      // Free tier limitations
      return {
        // Core Features
        unlimitedNotes: false, // Limited to 100 notes
        unlimitedNotebooks: false, // Limited to 5 notebooks
        unlimitedTags: false, // Limited to 20 tags
        
        // Advanced Note-Taking
        handwritingRecognition: false,
        voiceToText: false, // Limited to 5 minutes per month
        drawingTools: false,
        advancedEditor: false,
        
        // Productivity Features
        webClipping: false,
        documentScanning: false,
        pdfAnnotation: false,
        mindMapping: false,
        
        // Collaboration
        noteSharing: false,
        realTimeCollaboration: false,
        teamWorkspaces: false,
        
        // Storage & Sync
        unlimitedCloudStorage: false, // Limited to 100MB
        offlineAccess: true, // Always available
        prioritySync: false,
        
        // Export & Backup
        advancedExport: false, // Only basic text export
        automaticBackup: false,
        
        // Customization
        customThemes: false,
        advancedSearch: false,
        
        // Support
        prioritySupport: false,
      };
    }

    // Premium tier - all features unlocked
    return {
      // Core Features
      unlimitedNotes: true,
      unlimitedNotebooks: true,
      unlimitedTags: true,
      
      // Advanced Note-Taking
      handwritingRecognition: true,
      voiceToText: true,
      drawingTools: true,
      advancedEditor: true,
      
      // Productivity Features
      webClipping: true,
      documentScanning: true,
      pdfAnnotation: true,
      mindMapping: true,
      
      // Collaboration
      noteSharing: true,
      realTimeCollaboration: true,
      teamWorkspaces: true,
      
      // Storage & Sync
      unlimitedCloudStorage: true,
      offlineAccess: true,
      prioritySync: true,
      
      // Export & Backup
      advancedExport: true,
      automaticBackup: true,
      
      // Customization
      customThemes: true,
      advancedSearch: true,
      
      // Support
      prioritySupport: true,
    };
  }

  // Feature gating helpers
  canUseFeature(feature: keyof PremiumFeatures): boolean {
    const features = this.getPremiumFeatures();
    return features[feature];
  }

  async checkFeatureAccess(feature: keyof PremiumFeatures): Promise<{
    hasAccess: boolean;
    shouldShowPaywall: boolean;
    message?: string;
  }> {
    const hasAccess = this.canUseFeature(feature);
    
    if (hasAccess) {
      return { hasAccess: true, shouldShowPaywall: false };
    }

    // Feature-specific messaging
    const featureMessages: Partial<Record<keyof PremiumFeatures, string>> = {
      handwritingRecognition: 'Handwriting recognition is available with Premium',
      voiceToText: 'Unlimited voice notes require Premium',
      webClipping: 'Web clipping is a Premium feature',
      unlimitedCloudStorage: 'Get unlimited storage with Premium',
      realTimeCollaboration: 'Real-time collaboration requires Premium',
      advancedExport: 'Advanced export options are Premium features',
    };

    return {
      hasAccess: false,
      shouldShowPaywall: true,
      message: featureMessages[feature] || 'This feature requires Premium',
    };
  }

  private async trackPurchaseEvent(plan: SubscriptionPlan, customerInfo: CustomerInfo): Promise<void> {
    try {
      // Track purchase for analytics
      const eventData = {
        productId: plan.product.identifier,
        planType: plan.packageType,
        price: plan.product.price,
        currency: plan.product.currencyCode,
        userId: await this.getUserId(),
        timestamp: new Date().toISOString(),
      };

      // Send to your analytics service
      console.log('📊 Purchase tracked:', eventData);
      
      // You can integrate with analytics services like:
      // - Firebase Analytics
      // - Mixpanel
      // - Amplitude
      // await Analytics.track('subscription_purchased', eventData);
      
    } catch (error) {
      console.error('Failed to track purchase event:', error);
    }
  }

  // Usage tracking for free tier limits
  async checkUsageLimit(feature: string): Promise<{
    canUse: boolean;
    currentUsage: number;
    limit: number;
    shouldShowPaywall: boolean;
  }> {
    const features = this.getPremiumFeatures();
    
    // If premium, no limits
    if (this.getSubscriptionStatus().isPremium) {
      return { canUse: true, currentUsage: 0, limit: -1, shouldShowPaywall: false };
    }

    // Get current usage from storage
    const usageKey = `usage_${feature}_${new Date().toISOString().slice(0, 7)}`; // Monthly tracking
    const currentUsageStr = await AsyncStorage.getItem(usageKey);
    const currentUsage = parseInt(currentUsageStr || '0', 10);

    // Define limits for free tier
    const limits: Record<string, number> = {
      notes: 100,
      notebooks: 5,
      tags: 20,
      voiceMinutes: 5,
      cloudStorageMB: 100,
      exports: 3,
    };

    const limit = limits[feature] || 0;
    const canUse = currentUsage < limit;

    return {
      canUse,
      currentUsage,
      limit,
      shouldShowPaywall: !canUse,
    };
  }

  async incrementUsage(feature: string): Promise<void> {
    const usageKey = `usage_${feature}_${new Date().toISOString().slice(0, 7)}`;
    const currentUsageStr = await AsyncStorage.getItem(usageKey);
    const currentUsage = parseInt(currentUsageStr || '0', 10);
    
    await AsyncStorage.setItem(usageKey, (currentUsage + 1).toString());
  }

  // Logout/cleanup
  async logout(): Promise<void> {
    try {
      await Purchases.logOut();
      this.customerInfo = null;
      console.log('✅ User logged out from RevenueCat');
    } catch (error) {
      console.error('Failed to logout from RevenueCat:', error);
    }
  }
}

// Export singleton instance
export const subscriptionService = SubscriptionService.getInstance();

// Export types
export default SubscriptionService;