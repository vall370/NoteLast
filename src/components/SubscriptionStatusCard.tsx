import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { subscriptionService, SubscriptionStatus } from '../services/subscriptionService';
import Paywall from './Paywall';

interface SubscriptionStatusCardProps {
  onPress?: () => void;
  showUpgradeButton?: boolean;
}

const SubscriptionStatusCard: React.FC<SubscriptionStatusCardProps> = ({
  onPress,
  showUpgradeButton = true,
}) => {
  const [subscriptionStatus, setSubscriptionStatus] = useState<SubscriptionStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showPaywall, setShowPaywall] = useState(false);

  useEffect(() => {
    loadSubscriptionStatus();
  }, []);

  const loadSubscriptionStatus = async () => {
    setIsLoading(true);
    try {
      await subscriptionService.initialize();
      await subscriptionService.refreshCustomerInfo();
      const status = subscriptionService.getSubscriptionStatus();
      setSubscriptionStatus(status);
    } catch (error) {
      console.error('Failed to load subscription status:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCardPress = () => {
    if (onPress) {
      onPress();
    } else if (!subscriptionStatus?.isPremium) {
      setShowPaywall(true);
    }
  };

  const handleManageSubscription = () => {
    Alert.alert(
      'Manage Subscription',
      'To manage your subscription, go to your device\'s App Store or Play Store settings.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => {
          // This would open the appropriate store settings
          Alert.alert('Info', 'Please go to your App Store or Play Store to manage subscriptions.');
        }},
      ]
    );
  };

  const formatExpirationDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const getStatusInfo = () => {
    if (!subscriptionStatus) {
      return {
        title: 'Free Plan',
        subtitle: 'Limited features',
        icon: 'person-outline' as const,
        color: '#666',
        backgroundColor: '#f8f9fa',
        borderColor: '#e0e0e0',
      };
    }

    if (subscriptionStatus.isPremium) {
      const isLifetime = subscriptionStatus.planType === 'lifetime';
      
      return {
        title: isLifetime ? 'Premium Lifetime' : 'Premium Monthly',
        subtitle: isLifetime 
          ? 'Unlimited access forever' 
          : subscriptionStatus.expiresDate 
            ? `Renews ${formatExpirationDate(subscriptionStatus.expiresDate)}`
            : 'Active subscription',
        icon: 'star' as const,
        color: '#2e7d32',
        backgroundColor: '#f0fff4',
        borderColor: '#2e7d32',
      };
    }

    return {
      title: 'Free Plan',
      subtitle: 'Upgrade to unlock all features',
      icon: 'person-outline' as const,
      color: '#666',
      backgroundColor: '#f8f9fa',
      borderColor: '#e0e0e0',
    };
  };

  const statusInfo = getStatusInfo();

  if (isLoading) {
    return (
      <View style={[styles.card, { backgroundColor: statusInfo.backgroundColor, borderColor: statusInfo.borderColor }]}>
        <ActivityIndicator size="small" color={statusInfo.color} />
        <Text style={[styles.loadingText, { color: statusInfo.color }]}>Loading...</Text>
      </View>
    );
  }

  return (
    <>
      <TouchableOpacity
        style={[
          styles.card,
          {
            backgroundColor: statusInfo.backgroundColor,
            borderColor: statusInfo.borderColor,
          }
        ]}
        onPress={handleCardPress}
        activeOpacity={0.7}
      >
        <View style={styles.cardContent}>
          <View style={[styles.iconContainer, { backgroundColor: statusInfo.color + '20' }]}>
            <Ionicons name={statusInfo.icon} size={24} color={statusInfo.color} />
          </View>
          
          <View style={styles.textContent}>
            <Text style={[styles.title, { color: statusInfo.color }]}>
              {statusInfo.title}
            </Text>
            <Text style={styles.subtitle}>
              {statusInfo.subtitle}
            </Text>
            
            {/* Trial info */}
            {subscriptionStatus?.isInTrialPeriod && subscriptionStatus.trialExpiresDate && (
              <Text style={styles.trialInfo}>
                Trial ends {formatExpirationDate(subscriptionStatus.trialExpiresDate)}
              </Text>
            )}
          </View>

          <View style={styles.actionContainer}>
            {subscriptionStatus?.isPremium ? (
              <TouchableOpacity
                style={styles.manageButton}
                onPress={handleManageSubscription}
              >
                <Ionicons name="settings-outline" size={16} color={statusInfo.color} />
              </TouchableOpacity>
            ) : showUpgradeButton ? (
              <TouchableOpacity
                style={[styles.upgradeButton, { backgroundColor: statusInfo.color }]}
                onPress={() => setShowPaywall(true)}
              >
                <Text style={styles.upgradeButtonText}>Upgrade</Text>
              </TouchableOpacity>
            ) : (
              <Ionicons name="chevron-forward" size={20} color={statusInfo.color} />
            )}
          </View>
        </View>

        {/* Premium features preview */}
        {!subscriptionStatus?.isPremium && (
          <View style={styles.featuresPreview}>
            <Text style={styles.featuresTitle}>Premium features:</Text>
            <View style={styles.featuresList}>
              <Text style={styles.featureItem}>• Unlimited notes & notebooks</Text>
              <Text style={styles.featureItem}>• Handwriting recognition</Text>
              <Text style={styles.featureItem}>• Advanced drawing tools</Text>
              <Text style={styles.featureItem}>• Web clipping & more</Text>
            </View>
          </View>
        )}
      </TouchableOpacity>

      <Paywall
        visible={showPaywall}
        onClose={() => setShowPaywall(false)}
        onSubscribe={(planType) => {
          setShowPaywall(false);
          loadSubscriptionStatus(); // Refresh status
        }}
        title="Upgrade to Premium"
        message="Unlock all premium features and take your note-taking to the next level"
      />
    </>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 20,
    marginHorizontal: 16,
    marginVertical: 8,
    borderWidth: 2,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  textContent: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
  },
  trialInfo: {
    fontSize: 12,
    color: '#ff6b35',
    fontWeight: '600',
    marginTop: 4,
  },
  actionContainer: {
    marginLeft: 12,
  },
  upgradeButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  upgradeButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  manageButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(46, 125, 50, 0.1)',
  },
  loadingText: {
    fontSize: 14,
    marginLeft: 8,
  },
  featuresPreview: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  featuresTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
  },
  featuresList: {
    gap: 4,
  },
  featureItem: {
    fontSize: 11,
    color: '#666',
    lineHeight: 16,
  },
});

export default SubscriptionStatusCard;