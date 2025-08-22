import { Router } from 'express';
import { authenticateToken, optionalAuth } from '../middleware/auth';
import { subscriptionService } from '../services/subscriptionService';
import { AppError } from '../utils/errors';
import { logWithContext } from '../utils/logger';
import crypto from 'crypto';

const router = Router();

// Get current user's subscription status
router.get('/status', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const subscription = await subscriptionService.getUserSubscription(userId);

    res.json({
      subscription,
    });

  } catch (error) {
    next(error);
  }
});

// Check if user has specific entitlement
router.get('/entitlements/:entitlement', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const { entitlement } = req.params;

    const hasEntitlement = await subscriptionService.hasEntitlement(userId, entitlement);

    res.json({
      entitlement,
      hasAccess: hasEntitlement,
    });

  } catch (error) {
    next(error);
  }
});

// Check if user can perform a specific action
router.post('/check-action', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const { action, context } = req.body;

    if (!action) {
      throw new AppError('Action is required', 400);
    }

    const result = await subscriptionService.canPerformAction(userId, action, context);

    res.json({
      action,
      allowed: result.allowed,
      reason: result.reason,
    });

  } catch (error) {
    next(error);
  }
});

// Get subscription plans (public endpoint)
router.get('/plans', optionalAuth, async (req, res, next) => {
  try {
    // This would typically come from a configuration file or database
    const plans = [
      {
        id: 'free',
        name: 'Free',
        price: 0,
        currency: 'USD',
        interval: 'month',
        features: [
          'Up to 100 notes per notebook',
          '100MB total storage',
          '5MB file upload limit',
          'Basic offline access',
          'Web, mobile, and desktop apps',
        ],
        limitations: [
          'No sharing or collaboration',
          'No voice notes or handwriting',
          'Limited search capabilities',
          'No data export',
        ],
      },
      {
        id: 'premium',
        name: 'Premium',
        price: 9.99,
        currency: 'USD',
        interval: 'month',
        yearlyPrice: 99.99,
        features: [
          'Up to 1,000 notes per notebook',
          '1GB total storage',
          '25MB file upload limit',
          'Voice notes and transcription',
          'Advanced search and filters',
          'Data export (PDF, Markdown)',
          'All Free features',
        ],
        popular: false,
      },
      {
        id: 'pro',
        name: 'Pro',
        price: 19.99,
        currency: 'USD',
        interval: 'month',
        yearlyPrice: 199.99,
        features: [
          'Unlimited notes',
          '10GB total storage',
          '100MB file upload limit',
          'Handwriting recognition',
          'Sharing and collaboration',
          'Real-time sync across all devices',
          'Priority customer support',
          'All Premium features',
        ],
        popular: true,
      },
      {
        id: 'team',
        name: 'Team',
        price: 49.99,
        currency: 'USD',
        interval: 'month',
        yearlyPrice: 499.99,
        features: [
          'Everything in Pro',
          '100GB shared storage',
          '500MB file upload limit',
          'Team management tools',
          'Advanced collaboration features',
          'Usage analytics and reporting',
          'Admin controls and permissions',
          'Priority support with dedicated account manager',
        ],
        popular: false,
        teamPlan: true,
      },
    ];

    // Add user's current plan if authenticated
    let currentPlan = null;
    if (req.user) {
      try {
        const subscription = await subscriptionService.getUserSubscription(req.user.id);
        currentPlan = subscription.subscriptionType || 'free';
      } catch (error) {
        // Ignore errors when getting subscription status
      }
    }

    res.json({
      plans,
      currentPlan,
    });

  } catch (error) {
    next(error);
  }
});

// RevenueCat webhook endpoint
router.post('/webhook/revenuecat', async (req, res, next) => {
  try {
    const signature = req.headers['x-revenuecat-signature'] as string;
    const payload = JSON.stringify(req.body);

    // Verify webhook signature
    if (!subscriptionService.verifyWebhookSignature(payload, signature)) {
      throw new AppError('Invalid webhook signature', 401);
    }

    // Process the webhook
    await subscriptionService.updateSubscriptionFromWebhook(req.body);

    logWithContext.info('RevenueCat webhook processed successfully', {
      eventType: req.body.event_type,
      appUserId: req.body.app_user_id,
    });

    res.json({ received: true });

  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    logWithContext.error('RevenueCat webhook processing failed', error, {
      body: req.body,
    });
    next(error);
  }
});

// Get upgrade URL (would redirect to RevenueCat or payment processor)
router.get('/upgrade', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const { plan } = req.query;

    // In a real implementation, this would:
    // 1. Create a checkout session with RevenueCat or Stripe
    // 2. Return the checkout URL
    // 3. Handle the redirect flow

    const upgradeUrl = `https://app.revenuecat.com/checkout/${plan}?user_id=${userId}`;

    logWithContext.userAction(userId, 'upgrade_initiated', 'subscription', plan as string);

    res.json({
      upgradeUrl,
      plan,
    });

  } catch (error) {
    next(error);
  }
});

// Cancel subscription (would typically call RevenueCat API)
router.post('/cancel', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const { reason, feedback } = req.body;

    // In a real implementation, this would:
    // 1. Call RevenueCat API to cancel the subscription
    // 2. Update the user's subscription status
    // 3. Send confirmation email

    logWithContext.userAction(userId, 'subscription_cancel_requested', 'subscription', userId, {
      reason,
      feedback,
    });

    res.json({
      message: 'Subscription cancellation requested',
      note: 'Your subscription will remain active until the end of the current billing period',
    });

  } catch (error) {
    next(error);
  }
});

// Reactivate subscription
router.post('/reactivate', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user!.id;

    // In a real implementation, this would:
    // 1. Call RevenueCat API to reactivate the subscription
    // 2. Update the user's subscription status

    logWithContext.userAction(userId, 'subscription_reactivate_requested', 'subscription', userId);

    res.json({
      message: 'Subscription reactivation requested',
    });

  } catch (error) {
    next(error);
  }
});

// Get subscription history
router.get('/history', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user!.id;

    // Get subscription-related activities
    const activities = await require('../config/database').prisma.activity.findMany({
      where: {
        userId,
        type: {
          in: [
            'subscription_initial_purchase',
            'subscription_renewal',
            'subscription_cancellation',
            'subscription_expiration',
            'subscription_uncancellation',
            'subscription_product_change',
          ]
        }
      },
      orderBy: {
        createdAt: 'desc'
      },
      take: 50,
    });

    const history = activities.map((activity: any) => ({
      id: activity.id,
      type: activity.type,
      data: activity.data,
      createdAt: activity.createdAt,
    }));

    res.json({
      history,
      count: history.length,
    });

  } catch (error) {
    next(error);
  }
});

// Admin endpoint: Get subscription statistics
router.get('/admin/stats', authenticateToken, async (req, res, next) => {
  try {
    // This should have proper admin authorization in a real app
    if (!req.user?.email?.includes('admin')) {
      throw new AppError('Admin access required', 403);
    }

    const stats = await subscriptionService.getSubscriptionStats();

    res.json(stats);

  } catch (error) {
    next(error);
  }
});

export default router;