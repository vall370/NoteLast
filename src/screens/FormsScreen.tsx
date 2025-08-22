import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { loadForms } from '../store/formsSlice';
import { Form } from '../types';

export default function FormsScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { forms, loading, error } = useSelector((state: RootState) => state.forms);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    dispatch(loadForms());
  }, [dispatch]);

  const onRefresh = async () => {
    setRefreshing(true);
    await dispatch(loadForms());
    setRefreshing(false);
  };

  const handleCreateForm = () => {
    // Navigate to form editor
    Alert.alert('Coming Soon', 'Form creation will be available soon!');
  };

  const handleFormPress = (form: Form) => {
    // Navigate to form editor or viewer
    Alert.alert('Form Details', `Form: ${form.title}`);
  };

  const handleFormOptions = (form: Form) => {
    Alert.alert(
      'Form Options',
      `Options for ${form.title}`,
      [
        { text: 'Edit', onPress: () => Alert.alert('Edit', 'Form editing coming soon!') },
        { text: 'Share', onPress: () => Alert.alert('Share', 'Form sharing coming soon!') },
        { text: 'Delete', style: 'destructive', onPress: () => Alert.alert('Delete', 'Form deletion coming soon!') },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const renderForm = ({ item }: { item: Form }) => (
    <TouchableOpacity style={styles.formCard} onPress={() => handleFormPress(item)}>
      <View style={styles.formHeader}>
        <View style={styles.formIcon}>
          <Ionicons name="list" size={24} color="#2e7d32" />
        </View>
        <View style={styles.formInfo}>
          <Text style={styles.formTitle} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.formDescription} numberOfLines={2}>
            {item.description || 'No description'}
          </Text>
          <View style={styles.formMeta}>
            <Text style={styles.formMetaText}>
              {item.isActive ? 'Active' : 'Inactive'} • {item.isPublic ? 'Public' : 'Private'}
            </Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.optionsButton}
          onPress={() => handleFormOptions(item)}
        >
          <Ionicons name="ellipsis-vertical" size={16} color="#999" />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Ionicons name="list-outline" size={64} color="#ccc" />
      <Text style={styles.emptyTitle}>No Forms Yet</Text>
      <Text style={styles.emptySubtitle}>
        Create your first form to collect data and responses
      </Text>
      <TouchableOpacity style={styles.createButton} onPress={handleCreateForm}>
        <Ionicons name="add" size={20} color="white" />
        <Text style={styles.createButtonText}>Create Form</Text>
      </TouchableOpacity>
    </View>
  );

  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Ionicons name="alert-circle-outline" size={48} color="#ff4444" />
        <Text style={styles.errorTitle}>Error Loading Forms</Text>
        <Text style={styles.errorMessage}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => dispatch(loadForms())}>
          <Text style={styles.retryButtonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Forms</Text>
        <TouchableOpacity style={styles.headerButton} onPress={handleCreateForm}>
          <Ionicons name="add" size={20} color="#2e7d32" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={forms}
        renderItem={renderForm}
        keyExtractor={(item) => item.id}
        contentContainerStyle={forms.length === 0 ? styles.emptyContainer : styles.list}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={!loading ? renderEmptyState : null}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
  },
  headerButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#f0f8f0',
  },
  list: {
    padding: 16,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  formCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#f0f0f0',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  formHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  formIcon: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#f0f8f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  formInfo: {
    flex: 1,
  },
  formTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  formDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
    marginBottom: 8,
  },
  formMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  formMetaText: {
    fontSize: 12,
    color: '#999',
  },
  optionsButton: {
    padding: 8,
    marginLeft: 8,
  },
  emptyState: {
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2e7d32',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8,
  },
  createButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginTop: 16,
    marginBottom: 8,
  },
  errorMessage: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 24,
  },
  retryButton: {
    backgroundColor: '#2e7d32',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
});