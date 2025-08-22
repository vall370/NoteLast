import React, { useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootState, AppDispatch } from '../store';
import { loadNotes, toggleFavorite } from '../store/notesSlice';
import { RootStackParamList } from '../types';
import NoteItem from '../components/NoteItem';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const FavoritesScreen: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigation = useNavigation<NavigationProp>();
  const { notes } = useSelector((state: RootState) => state.notes);

  useEffect(() => {
    dispatch(loadNotes());
  }, [dispatch]);

  const favoriteNotes = notes.filter(note => note.isFavorite && !note.isDeleted);

  const handleNotePress = (noteId: string) => {
    navigation.navigate('NoteEditor', { noteId });
  };

  const handleToggleFavorite = (noteId: string) => {
    dispatch(toggleFavorite(noteId));
  };

  const renderNoteItem = ({ item }: { item: typeof notes[0] }) => (
    <NoteItem
      note={item}
      onPress={() => handleNotePress(item.id)}
      onToggleFavorite={() => handleToggleFavorite(item.id)}
    />
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Favorites</Text>
      </View>

      {favoriteNotes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="heart-outline" size={64} color="#ccc" />
          <Text style={styles.emptyText}>No favorite notes yet</Text>
          <Text style={styles.emptySubText}>
            Tap the heart icon on any note to add it to favorites
          </Text>
        </View>
      ) : (
        <FlatList
          data={favoriteNotes}
          renderItem={renderNoteItem}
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2e7d32',
  },
  listContainer: {
    paddingBottom: 16,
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

export default FavoritesScreen;