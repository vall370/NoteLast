import React, { useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Alert,
} from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { Ionicons } from '@expo/vector-icons';
import { RootState, AppDispatch } from '../store';
import { loadNotes, permanentlyDeleteNote, restoreNote, emptyTrash } from '../store/notesSlice';

const TrashScreen: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const { notes } = useSelector((state: RootState) => state.notes);

  useEffect(() => {
    dispatch(loadNotes());
  }, [dispatch]);

  const trashedNotes = notes.filter(note => note.isDeleted);

  const handleRestore = (noteId: string) => {
    dispatch(restoreNote(noteId));
  };

  const handlePermanentDelete = (noteId: string) => {
    Alert.alert(
      'Permanently Delete',
      'This note will be permanently deleted and cannot be recovered. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Forever',
          style: 'destructive',
          onPress: () => dispatch(permanentlyDeleteNote(noteId)),
        },
      ]
    );
  };

  const handleEmptyTrash = () => {
    Alert.alert(
      'Empty Trash',
      'All trashed notes will be permanently deleted and cannot be recovered. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Empty Trash',
          style: 'destructive',
          onPress: () => dispatch(emptyTrash()),
        },
      ]
    );
  };

  const formatDate = (date: Date) => {
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const renderTrashItem = ({ item }: { item: typeof notes[0] }) => (
    <View style={styles.trashItem}>
      <View style={styles.itemInfo}>
        <Text style={styles.itemTitle} numberOfLines={1}>
          {item.title || 'Untitled'}
        </Text>
        <Text style={styles.itemContent} numberOfLines={2}>
          {item.content || 'No content'}
        </Text>
        <Text style={styles.deletedDate}>
          Deleted: {item.deletedAt ? formatDate(item.deletedAt) : 'Unknown'}
        </Text>
      </View>
      <View style={styles.itemActions}>
        <TouchableOpacity
          style={styles.restoreButton}
          onPress={() => handleRestore(item.id)}
        >
          <Ionicons name="refresh" size={20} color="#4caf50" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => handlePermanentDelete(item.id)}
        >
          <Ionicons name="trash" size={20} color="#f44336" />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Trash</Text>
        {trashedNotes.length > 0 && (
          <TouchableOpacity style={styles.emptyButton} onPress={handleEmptyTrash}>
            <Text style={styles.emptyButtonText}>Empty Trash</Text>
          </TouchableOpacity>
        )}
      </View>

      {trashedNotes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="trash-outline" size={64} color="#ccc" />
          <Text style={styles.emptyText}>Trash is empty</Text>
          <Text style={styles.emptySubText}>
            Deleted notes will appear here and can be restored for 30 days
          </Text>
        </View>
      ) : (
        <FlatList
          data={trashedNotes}
          renderItem={renderTrashItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
  },
  emptyButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#f44336',
  },
  emptyButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  listContainer: {
    padding: 16,
  },
  trashItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    marginBottom: 8,
    borderRadius: 8,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.22,
    shadowRadius: 2.22,
  },
  itemInfo: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  itemContent: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
    lineHeight: 20,
  },
  deletedDate: {
    fontSize: 12,
    color: '#999',
  },
  itemActions: {
    flexDirection: 'row',
    marginLeft: 12,
  },
  restoreButton: {
    padding: 8,
    marginRight: 8,
  },
  deleteButton: {
    padding: 8,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  emptyText: {
    fontSize: 18,
    color: '#666',
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubText: {
    fontSize: 14,
    color: '#999',
    marginTop: 8,
    textAlign: 'center',
  },
});

export default TrashScreen;