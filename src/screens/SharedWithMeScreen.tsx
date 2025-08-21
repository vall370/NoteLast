import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { SharedItem } from '../types';

const SharedWithMeScreen: React.FC = () => {
  const navigation = useNavigation();
  const [sharedItems, setSharedItems] = useState<SharedItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'accepted'>('all');
  const loading = false;

  // Mock data - will be connected to real API later
  useEffect(() => {
    // Mock shared items
    setSharedItems([
      {
        id: '1',
        type: 'note',
        itemId: 'note_1',
        sharedBy: 'john.doe@example.com',
        sharedWith: 'me@example.com',
        permissions: 'edit',
        sharedAt: new Date('2024-01-15'),
        acceptedAt: new Date('2024-01-16'),
        isAccepted: true,
      },
      {
        id: '2',
        type: 'notebook',
        itemId: 'notebook_1',
        sharedBy: 'jane.smith@example.com',
        sharedWith: 'me@example.com',
        permissions: 'view',
        sharedAt: new Date('2024-01-20'),
        isAccepted: false,
      },
    ]);
  }, []);

  const filteredItems = sharedItems.filter(item => {
    if (filter === 'pending') return !item.isAccepted;
    if (filter === 'accepted') return item.isAccepted;
    return true;
  });

  const getItemIcon = (type: string) => {
    switch (type) {
      case 'note': return 'document-text';
      case 'notebook': return 'folder';
      case 'task': return 'checkbox';
      case 'event': return 'calendar';
      case 'file': return 'document';
      case 'form': return 'list';
      default: return 'document-outline';
    }
  };

  const getPermissionColor = (permission: string) => {
    switch (permission) {
      case 'view': return '#2196f3';
      case 'edit': return '#ff9800';
      case 'admin': return '#f44336';
      default: return '#757575';
    }
  };

  const handleAcceptShare = (itemId: string) => {
    Alert.alert(
      'Accept Share',
      'Do you want to accept this shared item?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Accept',
          onPress: () => {
            setSharedItems(items =>
              items.map(item =>
                item.id === itemId
                  ? { ...item, isAccepted: true, acceptedAt: new Date() }
                  : item
              )
            );
          },
        },
      ]
    );
  };

  const handleRejectShare = (itemId: string) => {
    Alert.alert(
      'Reject Share',
      'Do you want to reject this shared item?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: () => {
            setSharedItems(items => items.filter(item => item.id !== itemId));
          },
        },
      ]
    );
  };

  const handleOpenItem = (item: SharedItem) => {
    if (!item.isAccepted) {
      Alert.alert('Item Not Accepted', 'Please accept the share first to view this item.');
      return;
    }

    // Navigate to appropriate screen based on item type
    switch (item.type) {
      case 'note':
        navigation.navigate('NoteEditor' as never, { noteId: item.itemId } as never);
        break;
      case 'task':
        navigation.navigate('TaskEditor' as never, { taskId: item.itemId } as never);
        break;
      case 'event':
        navigation.navigate('EventEditor' as never, { eventId: item.itemId } as never);
        break;
      case 'file':
        navigation.navigate('FileViewer' as never, { fileId: item.itemId } as never);
        break;
      case 'form':
        navigation.navigate('FormViewer' as never, { formId: item.itemId } as never);
        break;
      default:
        Alert.alert('Info', 'This item type is not yet supported.');
    }
  };

  const renderSharedItem = ({ item }: { item: SharedItem }) => (
    <View style={styles.itemCard}>
      <TouchableOpacity
        style={styles.itemContent}
        onPress={() => handleOpenItem(item)}
      >
        <View style={styles.itemHeader}>
          <View style={styles.itemTypeContainer}>
            <Ionicons 
              name={getItemIcon(item.type) as any} 
              size={24} 
              color="#2e7d32" 
            />
            <View style={styles.itemInfo}>
              <Text style={styles.itemType}>
                {item.type.charAt(0).toUpperCase() + item.type.slice(1)}
              </Text>
              <Text style={styles.sharedBy}>Shared by {item.sharedBy}</Text>
            </View>
          </View>
          
          <View style={[
            styles.permissionBadge, 
            { backgroundColor: getPermissionColor(item.permissions) }
          ]}>
            <Text style={styles.permissionText}>{item.permissions}</Text>
          </View>
        </View>

        <View style={styles.itemMeta}>
          <Text style={styles.sharedDate}>
            Shared {item.sharedAt.toLocaleDateString()}
          </Text>
          {item.isAccepted && item.acceptedAt && (
            <Text style={styles.acceptedDate}>
              Accepted {item.acceptedAt.toLocaleDateString()}
            </Text>
          )}
        </View>

        {!item.isAccepted && (
          <View style={styles.statusBadge}>
            <Ionicons name="time-outline" size={16} color="#ff9800" />
            <Text style={styles.statusText}>Pending</Text>
          </View>
        )}
      </TouchableOpacity>

      {!item.isAccepted && (
        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={[styles.actionButton, styles.acceptButton]}
            onPress={() => handleAcceptShare(item.id)}
          >
            <Ionicons name="checkmark" size={18} color="white" />
            <Text style={styles.actionButtonText}>Accept</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.rejectButton]}
            onPress={() => handleRejectShare(item.id)}
          >
            <Ionicons name="close" size={18} color="white" />
            <Text style={styles.actionButtonText}>Reject</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Shared With Me</Text>
      </View>

      <View style={styles.filterContainer}>
        {['all', 'pending', 'accepted'].map((filterType) => (
          <TouchableOpacity
            key={filterType}
            style={[
              styles.filterButton,
              filter === filterType && styles.activeFilterButton
            ]}
            onPress={() => setFilter(filterType as any)}
          >
            <Text style={[
              styles.filterText,
              filter === filterType && styles.activeFilterText
            ]}>
              {filterType.charAt(0).toUpperCase() + filterType.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <Text>Loading shared items...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          renderItem={renderSharedItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="people-outline" size={64} color="#ccc" />
              <Text style={styles.emptyText}>
                {filter === 'pending' 
                  ? 'No pending shares' 
                  : filter === 'accepted' 
                  ? 'No accepted shares'
                  : 'No shared items found'
                }
              </Text>
              <Text style={styles.emptySubtext}>
                Items shared with you will appear here
              </Text>
            </View>
          }
        />
      )}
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
  filterContainer: {
    flexDirection: 'row',
    padding: 15,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  filterButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 10,
    backgroundColor: '#f0f0f0',
  },
  activeFilterButton: {
    backgroundColor: '#2e7d32',
  },
  filterText: {
    color: '#757575',
    fontWeight: '500',
  },
  activeFilterText: {
    color: 'white',
  },
  list: {
    padding: 15,
  },
  itemCard: {
    backgroundColor: 'white',
    borderRadius: 8,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
    overflow: 'hidden',
  },
  itemContent: {
    padding: 15,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  itemTypeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  itemInfo: {
    marginLeft: 12,
    flex: 1,
  },
  itemType: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
  },
  sharedBy: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  permissionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  permissionText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '500',
    textTransform: 'uppercase',
  },
  itemMeta: {
    marginBottom: 8,
  },
  sharedDate: {
    fontSize: 12,
    color: '#999',
    marginBottom: 2,
  },
  acceptedDate: {
    fontSize: 12,
    color: '#4caf50',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#fff3e0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  statusText: {
    color: '#ff9800',
    fontSize: 12,
    fontWeight: '500',
    marginLeft: 4,
  },
  actionButtons: {
    flexDirection: 'row',
    backgroundColor: '#f8f8f8',
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 6,
    marginHorizontal: 4,
  },
  acceptButton: {
    backgroundColor: '#4caf50',
  },
  rejectButton: {
    backgroundColor: '#f44336',
  },
  actionButtonText: {
    color: 'white',
    fontWeight: '500',
    marginLeft: 4,
    fontSize: 14,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 50,
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
    marginTop: 10,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#ccc',
    marginTop: 8,
    textAlign: 'center',
  },
});

export default SharedWithMeScreen;