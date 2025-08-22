import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';

interface MoreItem {
  id: string;
  title: string;
  subtitle?: string;
  icon: string;
  route?: string;
  params?: any;
  action?: () => void;
  color?: string;
}

const MoreScreen: React.FC = () => {
  const navigation = useNavigation();

  const moreItems: MoreItem[] = [
    {
      id: 'calendar',
      title: 'Calendar',
      subtitle: 'View events and tasks',
      icon: 'calendar',
      route: 'Calendar',
      color: '#2e7d32',
    },
    {
      id: 'shared',
      title: 'Shared With Me',
      subtitle: 'Items others have shared',
      icon: 'people',
      route: 'SharedWithMe',
      color: '#1976d2',
    },
    {
      id: 'tags',
      title: 'Tags',
      subtitle: 'Organize with tags',
      icon: 'pricetag',
      route: 'MainTabs',
      color: '#7b1fa2',
    },
    {
      id: 'favorites',
      title: 'Favorites',
      subtitle: 'Your favorite items',
      icon: 'heart',
      route: 'MainTabs',
      color: '#c62828',
    },
    {
      id: 'trash',
      title: 'Trash',
      subtitle: 'Deleted items',
      icon: 'trash',
      route: 'MainTabs',
      color: '#616161',
    },
    {
      id: 'settings',
      title: 'Settings',
      subtitle: 'App preferences',
      icon: 'settings',
      route: 'Settings',
      color: '#455a64',
    },
  ];

  const handleItemPress = (item: MoreItem) => {
    if (item.action) {
      item.action();
    } else if (item.route) {
      navigation.navigate(item.route as never, item.params as never);
    }
  };

  const renderMoreItem = (item: MoreItem) => (
    <TouchableOpacity
      key={item.id}
      style={styles.moreItem}
      onPress={() => handleItemPress(item)}
    >
      <View style={[styles.iconContainer, { backgroundColor: item.color + '20' }]}>
        <Ionicons 
          name={item.icon as any} 
          size={24} 
          color={item.color || '#2e7d32'} 
        />
      </View>
      <View style={styles.itemContent}>
        <Text style={styles.itemTitle}>{item.title}</Text>
        {item.subtitle && (
          <Text style={styles.itemSubtitle}>{item.subtitle}</Text>
        )}
      </View>
      <Ionicons name="chevron-forward" size={20} color="#ccc" />
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>More</Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Quick Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.quickActions}>
            <TouchableOpacity 
              style={styles.quickAction}
              onPress={() => navigation.navigate('NoteEditor' as never, {} as never)}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: '#e8f5e8' }]}>
                <Ionicons name="add" size={24} color="#2e7d32" />
              </View>
              <Text style={styles.quickActionText}>New Note</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.quickAction}
              onPress={() => navigation.navigate('TaskEditor' as never, {} as never)}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: '#fff3e0' }]}>
                <Ionicons name="checkbox-outline" size={24} color="#ff9800" />
              </View>
              <Text style={styles.quickActionText}>New Task</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.quickAction}
              onPress={() => navigation.navigate('EventEditor' as never, {} as never)}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: '#e3f2fd' }]}>
                <Ionicons name="calendar-outline" size={24} color="#1976d2" />
              </View>
              <Text style={styles.quickActionText}>New Event</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Navigation Items */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Navigation</Text>
          <View style={styles.itemsList}>
            {moreItems.map(renderMoreItem)}
          </View>
        </View>

        {/* Statistics */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Statistics</Text>
          <View style={styles.statsContainer}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>0</Text>
              <Text style={styles.statLabel}>Notes</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>0</Text>
              <Text style={styles.statLabel}>Tasks</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>0</Text>
              <Text style={styles.statLabel}>Events</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>0</Text>
              <Text style={styles.statLabel}>Files</Text>
            </View>
          </View>
        </View>

        {/* App Info */}
        <View style={styles.section}>
          <View style={styles.appInfo}>
            <Text style={styles.appName}>EvernoteClone</Text>
            <Text style={styles.appVersion}>Version 1.0.0</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    padding: 20,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2e7d32',
  },
  content: {
    flex: 1,
  },
  section: {
    marginTop: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
    marginBottom: 12,
    marginHorizontal: 20,
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  quickAction: {
    alignItems: 'center',
  },
  quickActionIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  quickActionText: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },
  itemsList: {
    backgroundColor: 'white',
    marginHorizontal: 15,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  moreItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  itemContent: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
    marginBottom: 2,
  },
  itemSubtitle: {
    fontSize: 14,
    color: '#666',
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: 'white',
    marginHorizontal: 15,
    borderRadius: 8,
    paddingVertical: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2e7d32',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
  },
  appInfo: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  appName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  appVersion: {
    fontSize: 14,
    color: '#666',
  },
});

export default MoreScreen;