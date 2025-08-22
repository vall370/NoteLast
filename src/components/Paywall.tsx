import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  ActivityIndicator,
  Alert,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { subscriptionService, SubscriptionPlan, SubscriptionStatus } from '../services/subscriptionService';

interface PaywallProps {
  visible: boolean;
  onClose: () => void;
  onSubscribe?: (planType: 'monthly' | 'lifetime') => void;
  feature?: string;
  title?: string;
  message?: string;
}

const { width, height } = Dimensions.get('window');

const Paywall: React.FC<PaywallProps> = ({
  visible,
  onClose,
  onSubscribe,
  feature,
  title = 'Upgrade to Premium',
  message = 'Unlock all premium features',
}) => {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [subscriptionStatus, setSubscriptionStatus] = useState<SubscriptionStatus | null>(null);

  useEffect(() => {
    if (visible) {
      loadPlansAndStatus();
    }
  }, [visible]);

  const loadPlansAndStatus = async () => {
    setIsLoading(true);
    try {
      await subscriptionService.initialize();
      await subscriptionService.refreshCustomerInfo();
      
      const availablePlans = subscriptionService.getAvailablePlans();
      const status = subscriptionService.getSubscriptionStatus();
      
      setPlans(availablePlans);
      setSubscriptionStatus(status);
      
      // Pre-select monthly plan if available
      const monthlyPlan = availablePlans.find(p => p.packageType === 'monthly');
      if (monthlyPlan) {
        setSelectedPlan(monthlyPlan);
      } else if (availablePlans.length > 0) {
        setSelectedPlan(availablePlans[0]);
      }
    } catch (error) {
      console.error('Failed to load plans:', error);
      Alert.alert('Error', 'Failed to load subscription plans. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePurchase = async () => {
    if (!selectedPlan) return;

    setIsPurchasing(true);
    try {
      const result = await subscriptionService.purchasePlan(selectedPlan);
      
      Alert.alert(
        'Purchase Successful!',
        'Welcome to Premium! You now have access to all premium features.',
        [
          {
            text: 'Continue',
            onPress: () => {
              onSubscribe?.(selectedPlan.packageType as 'monthly' | 'lifetime');
              onClose();
            },
          },
        ]
      );
    } catch (error: any) {
      if (!error.message.includes('cancelled')) {
        Alert.alert('Purchase Failed', error.message || 'Something went wrong. Please try again.');
      }
    } finally {
      setIsPurchasing(false);
    }
  };

  const handleRestorePurchases = async () => {
    setIsPurchasing(true);
    try {
      const customerInfo = await subscriptionService.restorePurchases();
      const status = subscriptionService.getSubscriptionStatus();
      
      if (status.isPremium) {
        Alert.alert(
          'Purchases Restored!',
          'Your premium subscription has been restored.',
          [{ text: 'Continue', onPress: onClose }]
        );
      } else {
        Alert.alert('No Purchases Found', 'No previous purchases were found for this account.');
      }
    } catch (error: any) {
      Alert.alert('Restore Failed', error.message || 'Failed to restore purchases.');
    } finally {
      setIsPurchasing(false);
    }
  };

  const formatPrice = (plan: SubscriptionPlan) => {
    const price = plan.product.priceString;
    const period = plan.packageType === 'monthly' ? '/month' : '';
    return `${price}${period}`;
  };

  const getPopularBadge = (plan: SubscriptionPlan) => {
    return plan.packageType === 'monthly';
  };

  const getSavingsText = (plan: SubscriptionPlan) => {
    if (plan.packageType === 'lifetime') {
      const monthlyPlan = plans.find(p => p.packageType === 'monthly');
      if (monthlyPlan) {
        const monthlyCost = monthlyPlan.product.price;
        const lifetimeCost = plan.product.price;
        const monthsToBreakEven = Math.ceil(lifetimeCost / monthlyCost);
        return `Pay once, save after ${monthsToBreakEven} months`;
      }
    }
    return null;
  };

  const premiumFeatures = [
    { icon: 'create-outline', title: 'Handwriting Recognition', description: 'Convert handwriting to text' },
    { icon: 'mic-outline', title: 'Unlimited Voice Notes', description: 'No time limits on recordings' },
    { icon: 'brush-outline', title: 'Advanced Drawing Tools', description: 'Full creative toolkit' },
    { icon: 'globe-outline', title: 'Web Clipping', description: 'Save articles and web pages' },
    { icon: 'scan-outline', title: 'Document Scanning', description: 'OCR and PDF annotation' },
    { icon: 'people-outline', title: 'Real-time Collaboration', description: 'Work together seamlessly' },
    { icon: 'cloud-outline', title: 'Unlimited Cloud Storage', description: 'Never worry about space' },
    { icon: 'download-outline', title: 'Advanced Export Options', description: 'Export to any format' },
    { icon: 'color-palette-outline', title: 'Custom Themes', description: 'Personalize your experience' },
    { icon: 'headset-outline', title: 'Priority Support', description: '24/7 premium support' },
  ];

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <Text style={styles.headerTitle}>{title}</Text>
            <Text style={styles.headerSubtitle}>{message}</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color="#333" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          {/* Feature-specific message */}
          {feature && (
            <View style={styles.featureCallout}>
              <Ionicons name="star" size={24} color="#FFD700" />
              <Text style={styles.featureMessage}>
                Unlock {feature} with Premium
              </Text>
            </View>
          )}

          {/* Premium Features Grid */}
          <View style={styles.featuresSection}>
            <Text style={styles.sectionTitle}>Premium Features</Text>
            <View style={styles.featuresGrid}>
              {premiumFeatures.map((feature, index) => (
                <View key={index} style={styles.featureItem}>
                  <View style={styles.featureIcon}>
                    <Ionicons name={feature.icon as any} size={20} color="#2e7d32" />
                  </View>
                  <View style={styles.featureContent}>
                    <Text style={styles.featureTitle}>{feature.title}</Text>
                    <Text style={styles.featureDescription}>{feature.description}</Text>
                  </View>
                  <Ionicons name="checkmark-circle" size={20} color="#2e7d32" />
                </View>
              ))}
            </View>
          </View>

          {/* Subscription Plans */}
          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#2e7d32" />
              <Text style={styles.loadingText}>Loading subscription plans...</Text>
            </View>
          ) : (
            <View style={styles.plansSection}>
              <Text style={styles.sectionTitle}>Choose Your Plan</Text>
              
              {plans.map((plan) => {
                const isSelected = selectedPlan?.identifier === plan.identifier;
                const isPopular = getPopularBadge(plan);
                const savings = getSavingsText(plan);

                return (
                  <TouchableOpacity
                    key={plan.identifier}
                    style={[
                      styles.planCard,
                      isSelected && styles.selectedPlan,
                      isPopular && styles.popularPlan,
                    ]}
                    onPress={() => setSelectedPlan(plan)}
                  >
                    {isPopular && (
                      <View style={styles.popularBadge}>
                        <Text style={styles.popularBadgeText}>MOST POPULAR</Text>
                      </View>
                    )}
                    
                    <View style={styles.planHeader}>
                      <View style={styles.planInfo}>
                        <Text style={styles.planTitle}>
                          {plan.packageType === 'monthly' ? 'Monthly' : 'Lifetime'}
                        </Text>
                        <Text style={styles.planPrice}>{formatPrice(plan)}</Text>
                        {savings && (
                          <Text style={styles.savingsText}>{savings}</Text>
                        )}
                      </View>
                      
                      <View style={[
                        styles.radioButton,
                        isSelected && styles.radioButtonSelected
                      ]}>
                        {isSelected && (
                          <View style={styles.radioButtonInner} />
                        )}
                      </View>
                    </View>
                    
                    <Text style={styles.planDescription}>
                      {plan.product.description || 
                       (plan.packageType === 'monthly' 
                         ? 'Full access to all premium features'
                         : 'Pay once, use forever')}
                    </Text>

                    {/* Intro pricing */}
                    {plan.product.introPrice && (
                      <View style={styles.introPricing}>
                        <Text style={styles.introPriceText}>
                          Try {plan.product.introPrice.cycles} {plan.product.introPrice.period} 
                          for {plan.product.introPrice.priceString}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Trust indicators */}
          <View style={styles.trustSection}>
            <View style={styles.trustItem}>
              <Ionicons name="shield-checkmark" size={20} color="#2e7d32" />
              <Text style={styles.trustText}>Cancel anytime</Text>
            </View>
            <View style={styles.trustItem}>
              <Ionicons name="refresh" size={20} color="#2e7d32" />
              <Text style={styles.trustText}>7-day money back guarantee</Text>
            </View>
            <View style={styles.trustItem}>
              <Ionicons name="lock-closed" size={20} color="#2e7d32" />
              <Text style={styles.trustText}>Secure payments</Text>
            </View>
          </View>
        </ScrollView>

        {/* Bottom Actions */}
        <View style={styles.bottomActions}>
          <TouchableOpacity
            style={[
              styles.subscribeButton,
              (!selectedPlan || isPurchasing) && styles.subscribeButtonDisabled
            ]}
            onPress={handlePurchase}
            disabled={!selectedPlan || isPurchasing}
          >
            {isPurchasing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Text style={styles.subscribeButtonText}>
                  {selectedPlan ? `Subscribe ${formatPrice(selectedPlan)}` : 'Select a Plan'}
                </Text>
                <Ionicons name="arrow-forward" size={20} color="#fff" />
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.restoreButton}
            onPress={handleRestorePurchases}
            disabled={isPurchasing}
          >
            <Text style={styles.restoreButtonText}>Restore Purchases</Text>
          </TouchableOpacity>

          {/* Terms and Privacy */}
          <View style={styles.legalSection}>
            <Text style={styles.legalText}>
              By subscribing, you agree to our{' '}
              <Text style={styles.legalLink}>Terms of Service</Text>
              {' '}and{' '}
              <Text style={styles.legalLink}>Privacy Policy</Text>
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: '#f8f9fa',
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    color: '#666',
  },
  closeButton: {
    padding: 8,
    marginTop: -8,
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: 20,
  },
  featureCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbf0',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#ffd700',
  },
  featureMessage: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginLeft: 12,
  },
  featuresSection: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 16,
  },
  featuresGrid: {
    gap: 12,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#e8f5e8',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  featureContent: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  featureDescription: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    fontSize: 14,
    color: '#666',
    marginTop: 12,
  },
  plansSection: {
    marginBottom: 32,
  },
  planCard: {
    borderWidth: 2,
    borderColor: '#e0e0e0',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    position: 'relative',
  },
  selectedPlan: {
    borderColor: '#2e7d32',
    backgroundColor: '#f8fff8',
  },
  popularPlan: {
    borderColor: '#FFD700',
    backgroundColor: '#fffbf0',
  },
  popularBadge: {
    position: 'absolute',
    top: -8,
    left: 20,
    backgroundColor: '#FFD700',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  popularBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#333',
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  planInfo: {
    flex: 1,
  },
  planTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  planPrice: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2e7d32',
    marginTop: 4,
  },
  savingsText: {
    fontSize: 12,
    color: '#ff6b35',
    fontWeight: '600',
    marginTop: 2,
  },
  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#e0e0e0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioButtonSelected: {
    borderColor: '#2e7d32',
  },
  radioButtonInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#2e7d32',
  },
  planDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
  introPricing: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  introPriceText: {
    fontSize: 12,
    color: '#2e7d32',
    fontWeight: '600',
  },
  trustSection: {
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    marginBottom: 20,
  },
  trustItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  trustText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 12,
  },
  bottomActions: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  subscribeButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#2e7d32',
    paddingVertical: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  subscribeButtonDisabled: {
    backgroundColor: '#ccc',
  },
  subscribeButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
    marginRight: 8,
  },
  restoreButton: {
    alignItems: 'center',
    paddingVertical: 12,
    marginBottom: 16,
  },
  restoreButtonText: {
    fontSize: 14,
    color: '#2e7d32',
    fontWeight: '600',
  },
  legalSection: {
    alignItems: 'center',
  },
  legalText: {
    fontSize: 11,
    color: '#999',
    textAlign: 'center',
    lineHeight: 16,
  },
  legalLink: {
    color: '#2e7d32',
    textDecorationLine: 'underline',
  },
});

export default Paywall;