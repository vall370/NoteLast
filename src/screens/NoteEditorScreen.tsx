import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { RootState, AppDispatch } from '../store';
import { saveNote } from '../store/notesSlice';
import { RootStackParamList, Note, NoteAttachment } from '../types';
import RichTextEditor from '../components/RichTextEditor';
import AttachmentManager from '../components/AttachmentManager';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'NoteEditor'>;
type RouteProp_ = RouteProp<RootStackParamList, 'NoteEditor'>;

const NoteEditorScreen: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProp_>();
  const { notes } = useSelector((state: RootState) => state.notes);
  const { notebooks } = useSelector((state: RootState) => state.notebooks);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [notebookId, setNotebookId] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [attachments, setAttachments] = useState<NoteAttachment[]>([]);

  const noteId = route.params?.noteId;
  const existingNote = noteId ? notes.find(n => n.id === noteId) : null;

  useEffect(() => {
    if (existingNote) {
      setTitle(existingNote.title);
      setContent(existingNote.content);
      setTags(existingNote.tags);
      setNotebookId(existingNote.notebookId);
      setIsFavorite(existingNote.isFavorite);
      setAttachments(existingNote.attachments || []);
    } else {
      setNotebookId(route.params?.notebookId || (notebooks.length > 0 ? notebooks[0].id : ''));
    }
  }, [existingNote, route.params, notebooks]);

  const handleSave = async () => {
    if (!title.trim() && !content.trim()) {
      Alert.alert('Empty Note', 'Please add a title or content to save the note.');
      return;
    }

    const now = new Date();
    const note: Note = {
      id: noteId || `note_${Date.now()}`,
      title: title.trim() || 'Untitled',
      content: content.trim(),
      notebookId,
      tags,
      attachments,
      createdAt: existingNote?.createdAt || now,
      updatedAt: now,
      isFavorite,
      isPinned: existingNote?.isPinned || false,
      isDeleted: false,
      reminderDate: existingNote?.reminderDate,
    };

    try {
      await dispatch(saveNote(note)).unwrap();
      navigation.goBack();
    } catch (error) {
      Alert.alert('Error', 'Failed to save note. Please try again.');
    }
  };

  const handleAddTag = () => {
    if (tagInput.trim() && !tags.includes(tagInput.trim())) {
      setTags([...tags, tagInput.trim()]);
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter(tag => tag !== tagToRemove));
  };

  const renderTag = (tag: string, index: number) => (
    <View key={index} style={styles.tag}>
      <Text style={styles.tagText}>#{tag}</Text>
      <TouchableOpacity onPress={() => handleRemoveTag(tag)} style={styles.removeTagButton}>
        <Ionicons name="close" size={14} color="#666" />
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {existingNote ? 'Edit Note' : 'New Note'}
          </Text>
          <TouchableOpacity onPress={handleSave} style={styles.saveButton}>
            <Ionicons name="checkmark" size={24} color="#2e7d32" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <TextInput
            style={styles.titleInput}
            placeholder="Note title..."
            value={title}
            onChangeText={setTitle}
            multiline
            fontSize={20}
            fontWeight="bold"
          />

          <TouchableOpacity
            style={styles.favoriteButton}
            onPress={() => setIsFavorite(!isFavorite)}
          >
            <Ionicons
              name={isFavorite ? 'heart' : 'heart-outline'}
              size={20}
              color={isFavorite ? '#e91e63' : '#666'}
            />
            <Text style={styles.favoriteText}>
              {isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            </Text>
          </TouchableOpacity>

          <View style={styles.notebookSection}>
            <Text style={styles.sectionTitle}>Notebook:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {notebooks.map((notebook) => (
                <TouchableOpacity
                  key={notebook.id}
                  style={[
                    styles.notebookButton,
                    notebookId === notebook.id && styles.selectedNotebookButton
                  ]}
                  onPress={() => setNotebookId(notebook.id)}
                >
                  <Text style={[
                    styles.notebookButtonText,
                    notebookId === notebook.id && styles.selectedNotebookButtonText
                  ]}>
                    {notebook.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <View style={styles.tagsSection}>
            <Text style={styles.sectionTitle}>Tags:</Text>
            <View style={styles.tagsContainer}>
              {tags.map(renderTag)}
            </View>
            <View style={styles.addTagContainer}>
              <TextInput
                style={styles.tagInput}
                placeholder="Add tag..."
                value={tagInput}
                onChangeText={setTagInput}
                onSubmitEditing={handleAddTag}
                returnKeyType="done"
              />
              <TouchableOpacity onPress={handleAddTag} style={styles.addTagButton}>
                <Ionicons name="add" size={20} color="#2e7d32" />
              </TouchableOpacity>
            </View>
          </View>

          <AttachmentManager
            attachments={attachments}
            onAttachmentsChange={setAttachments}
          />

          <View style={styles.editorContainer}>
            <RichTextEditor
              content={content}
              onContentChange={setContent}
              placeholder="Start writing..."
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  keyboardAvoid: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  saveButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  titleInput: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    marginBottom: 16,
  },
  favoriteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    marginBottom: 16,
  },
  favoriteText: {
    marginLeft: 8,
    color: '#666',
    fontSize: 14,
  },
  notebookSection: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  notebookButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#f0f0f0',
    marginRight: 8,
  },
  selectedNotebookButton: {
    backgroundColor: '#2e7d32',
  },
  notebookButtonText: {
    color: '#666',
    fontSize: 14,
  },
  selectedNotebookButtonText: {
    color: '#fff',
  },
  tagsSection: {
    marginBottom: 16,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 8,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e3f2fd',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginRight: 8,
    marginBottom: 8,
  },
  tagText: {
    color: '#1976d2',
    fontSize: 14,
  },
  removeTagButton: {
    marginLeft: 4,
  },
  addTagContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  tagInput: {
    flex: 1,
    fontSize: 14,
    color: '#333',
  },
  addTagButton: {
    marginLeft: 8,
  },
  editorContainer: {
    flex: 1,
    minHeight: 300,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    marginVertical: 16,
  },
});

export default NoteEditorScreen;