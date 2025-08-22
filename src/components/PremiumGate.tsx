import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { subscriptionService, PremiumFeatures } from '../services/subscriptionService';
import Paywall from './Paywall';

interface PremiumGateProps {
  feature: keyof PremiumFeatures;
  children: React.ReactNode;
  fallbackComponent?: React.ReactNode;
  showInlineUpgrade?: boolean;
  customMessage?: string;
  onUpgradePress?: () => void;
}

const PremiumGate: React.FC<PremiumGateProps> = ({
  feature,
  children,
  fallbackComponent,
  showInlineUpgrade = true,
  customMessage,
  onUpgradePress,
}) => {
  const [hasAccess, setHasAccess] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const [loading, setLoading] = useState(true);
  const [featureMessage, setFeatureMessage] = useState<string>('');

  useEffect(() => {
    checkFeatureAccess();
  }, [feature]);

  const checkFeatureAccess = async () => {
    setLoading(true);
    try {
      await subscriptionService.initialize();
      const { hasAccess, shouldShowPaywall, message } = await subscriptionService.checkFeatureAccess(feature);
      
      setHasAccess(hasAccess);
      setFeatureMessage(message || '');
      
      if (shouldShowPaywall && !hasAccess) {
        // Don't auto-show paywall, let user trigger it
        setHasAccess(false);
      }
    } catch (error) {
      console.error('Failed to check feature access:', error);
      // On error, assume no access but don't show paywall automatically
      setHasAccess(false);
    } finally {
      setLoading(false);
    }
  };

  const handleUpgradePress = () => {
    if (onUpgradePress) {
      onUpgradePress();
    } else {
      setShowPaywall(true);
    }
  };

  const handleSubscriptionComplete = (planType: 'monthly' | 'lifetime') => {
    setShowPaywall(false);
    // Refresh access status
    checkFeatureAccess();
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Checking access...</Text>
      </View>
    );
  }

  if (hasAccess) {
    return <>{children}</>;
  }

  // Show fallback component if provided
  if (fallbackComponent) {
    return <>{fallbackComponent}</>;
  }

  // Show inline upgrade prompt
  if (showInlineUpgrade) {
    return (
      <>
        <View style={styles.upgradeContainer}>
          <View style={styles.upgradeContent}>
            <View style={styles.upgradeIcon}>
              <Ionicons name="star" size={24} color="#FFD700" />
            </View>
            <View style={styles.upgradeText}>
              <Text style={styles.upgradeTitle}>Premium Feature</Text>
              <Text style={styles.upgradeMessage}>
                {customMessage || featureMessage}
              </Text>
            </View>
          </View>
          <TouchableOpacity 
            style={styles.upgradeButton}
            onPress={handleUpgradePress}
          >
            <Text style={styles.upgradeButtonText}>Upgrade</Text>
            <Ionicons name="arrow-forward" size={16} color="#fff" />
          </TouchableOpacity>
        </View>

        <Paywall
          visible={showPaywall}
          onClose={() => setShowPaywall(false)}
          onSubscribe={handleSubscriptionComplete}
          feature={getFeatureDisplayName(feature)}
          title="Upgrade to Premium"
          message={customMessage || featureMessage}
        />
      </>
    );
  }

  // Don't render anything if no access and no fallback
  return null;
};

const getFeatureDisplayName = (feature: keyof PremiumFeatures): string => {
  const featureNames: Record<keyof PremiumFeatures, string> = {
    unlimitedNotes: 'Unlimited Notes',
    unlimitedNotebooks: 'Unlimited Notebooks',
    unlimitedTags: 'Unlimited Tags',
    handwritingRecognition: 'Handwriting Recognition',
    voiceToText: 'Voice to Text',
    drawingTools: 'Drawing Tools',
    advancedEditor: 'Advanced Editor',
    webClipping: 'Web Clipping',
    documentScanning: 'Document Scanning',
    pdfAnnotation: 'PDF Annotation',
    mindMapping: 'Mind Mapping',
    noteSharing: 'Note Sharing',
    realTimeCollaboration: 'Real-time Collaboration',
    teamWorkspaces: 'Team Workspaces',
    unlimitedCloudStorage: 'Unlimited Cloud Storage',
    offlineAccess: 'Offline Access',
    prioritySync: 'Priority Sync',
    advancedExport: 'Advanced Export',
    automaticBackup: 'Automatic Backup',
    customThemes: 'Custom Themes',
    advancedSearch: 'Advanced Search',
    prioritySupport: 'Priority Support',
  };

  return featureNames[feature] || feature;
};

// Helper component for usage-based limits
interface UsageLimitGateProps {
  feature: string;
  children: React.ReactNode;
  onLimitReached?: () => void;
  showUsageInfo?: boolean;
}

export const UsageLimitGate: React.FC<UsageLimitGateProps> = ({
  feature,
  children,
  onLimitReached,
  showUsageInfo = true,
}) => {
  const [canUse, setCanUse] = useState(true);
  const [currentUsage, setCurrentUsage] = useState(0);
  const [limit, setLimit] = useState(0);
  const [showPaywall, setShowPaywall] = useState(false);

  useEffect(() => {
    checkUsageLimit();
  }, [feature]);

  const checkUsageLimit = async () => {
    try {
      await subscriptionService.initialize();
      const { canUse, currentUsage, limit, shouldShowPaywall } = 
        await subscriptionService.checkUsageLimit(feature);
      
      setCanUse(canUse);
      setCurrentUsage(currentUsage);
      setLimit(limit);

      if (!canUse && shouldShowPaywall && onLimitReached) {
        onLimitReached();
      }
    } catch (error) {
      console.error('Failed to check usage limit:', error);
    }
  };

  const handleUpgrade = () => {
    setShowPaywall(true);
  };

  if (!canUse) {
    return (
      <>
        <View style={styles.limitContainer}>
          <View style={styles.limitHeader}>
            <Ionicons name="information-circle" size={24} color="#ff6b35" />
            <Text style={styles.limitTitle}>Usage Limit Reached</Text>
          </View>
          <Text style={styles.limitMessage}>
            You've reached your limit of {limit} {feature} this month.
            {'\n'}Upgrade to Premium for unlimited access.
          </Text>
          <TouchableOpacity style={styles.limitButton} onPress={handleUpgrade}>
            <Text style={styles.limitButtonText}>Upgrade to Premium</Text>
          </TouchableOpacity>
        </View>

        <Paywall
          visible={showPaywall}
          onClose={() => setShowPaywall(false)}
          feature={feature}
          title="Upgrade for Unlimited Access"
          message={`Get unlimited ${feature} with Premium`}
        />
      </>
    );
  }

  return (
    <>
      {children}
      {showUsageInfo && limit > 0 && (
        <View style={styles.usageInfo}>
          <Text style={styles.usageText}>
            {currentUsage}/{limit} {feature} used this month
          </Text>
          {currentUsage / limit > 0.8 && (
            <TouchableOpacity style={styles.usageUpgradeButton} onPress={handleUpgrade}>
              <Text style={styles.usageUpgradeText}>Upgrade</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 14,
    color: '#666',
  },
  upgradeContainer: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    padding: 16,
    margin: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  upgradeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  upgradeIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fffbf0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  upgradeText: {
    flex: 1,
  },
  upgradeTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  upgradeMessage: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  upgradeButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#2e7d32',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  upgradeButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
    marginRight: 6,
  },
  limitContainer: {
    backgroundColor: '#fff5f5',
    borderRadius: 12,
    padding: 20,
    margin: 16,
    borderWidth: 1,
    borderColor: '#fed7d7',
    alignItems: 'center',
  },
  limitHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  limitTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 8,
  },
  limitMessage: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
  },
  limitButton: {
    backgroundColor: '#2e7d32',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  limitButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  usageInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    margin: 16,
  },
  usageText: {
    fontSize: 12,
    color: '#666',
  },
  usageUpgradeButton: {
    backgroundColor: '#2e7d32',
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  usageUpgradeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#fff',
  },
});

export default PremiumGate;