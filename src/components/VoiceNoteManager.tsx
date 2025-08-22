import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import { localDB } from '../services/localDatabase';
import { NoteAttachment } from '../types';

interface VoiceNote {
  id: string;
  noteId: string;
  audioPath: string;
  transcription: string;
  duration: number;
  createdAt: Date;
  isPlaying: boolean;
}

interface VoiceNoteManagerProps {
  noteId: string;
  voiceNotes: VoiceNote[];
  onAddVoiceNote: () => void;
  onDeleteVoiceNote: (voiceNoteId: string) => void;
  onTranscriptionUpdate: (voiceNoteId: string, transcription: string) => void;
}

const VoiceNoteManager: React.FC<VoiceNoteManagerProps> = ({
  noteId,
  voiceNotes,
  onAddVoiceNote,
  onDeleteVoiceNote,
  onTranscriptionUpdate,
}) => {
  const [playingSound, setPlayingSound] = useState<Audio.Sound | null>(null);
  const [playingNoteId, setPlayingNoteId] = useState<string | null>(null);
  const [playbackStatus, setPlaybackStatus] = useState<any>(null);
  const [editingTranscription, setEditingTranscription] = useState<string | null>(null);
  const [editedText, setEditedText] = useState('');

  useEffect(() => {
    return () => {
      // Cleanup sound on unmount
      if (playingSound) {
        playingSound.unloadAsync();
      }
    };
  }, [playingSound]);

  const playVoiceNote = async (voiceNote: VoiceNote) => {
    try {
      // Stop currently playing sound
      if (playingSound) {
        await playingSound.unloadAsync();
        setPlayingSound(null);
        setPlayingNoteId(null);
      }

      // Load and play new sound
      const { sound } = await Audio.Sound.createAsync(
        { uri: voiceNote.audioPath },
        { shouldPlay: true }
      );

      sound.setOnPlaybackStatusUpdate((status) => {
        setPlaybackStatus(status);
        if (status.isLoaded && status.didJustFinish) {
          setPlayingNoteId(null);
          setPlayingSound(null);
        }
      });

      setPlayingSound(sound);
      setPlayingNoteId(voiceNote.id);
    } catch (error) {
      console.error('Error playing voice note:', error);
      Alert.alert('Playback Error', 'Failed to play voice note');
    }
  };

  const stopPlayback = async () => {
    if (playingSound) {
      await playingSound.stopAsync();
      await playingSound.unloadAsync();
      setPlayingSound(null);
      setPlayingNoteId(null);
    }
  };

  const formatDuration = (durationMs: number) => {
    const seconds = Math.floor(durationMs / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const formatPlaybackTime = () => {
    if (!playbackStatus?.isLoaded) return '0:00';
    
    const currentTime = playbackStatus.positionMillis || 0;
    const totalTime = playbackStatus.durationMillis || 0;
    
    return `${formatDuration(currentTime)} / ${formatDuration(totalTime)}`;
  };

  const handleEditTranscription = (voiceNote: VoiceNote) => {
    setEditingTranscription(voiceNote.id);
    setEditedText(voiceNote.transcription);
  };

  const saveTranscriptionEdit = async () => {
    if (editingTranscription) {
      onTranscriptionUpdate(editingTranscription, editedText);
      setEditingTranscription(null);
      setEditedText('');
    }
  };

  const cancelTranscriptionEdit = () => {
    setEditingTranscription(null);
    setEditedText('');
  };

  const confirmDeleteVoiceNote = (voiceNote: VoiceNote) => {
    Alert.alert(
      'Delete Voice Note',
      'Are you sure you want to delete this voice note?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => onDeleteVoiceNote(voiceNote.id),
        },
      ]
    );
  };

  const shareTranscription = (transcription: string) => {
    // Implementation would use React Native sharing
    Alert.alert(
      'Share Transcription',
      'Feature coming soon!',
      [{ text: 'OK' }]
    );
  };

  const renderVoiceNote = (voiceNote: VoiceNote) => {
    const isPlaying = playingNoteId === voiceNote.id;

    return (
      <View key={voiceNote.id} style={styles.voiceNoteItem}>
        {/* Audio Controls */}
        <View style={styles.audioControls}>
          <TouchableOpacity
            style={styles.playButton}
            onPress={() => isPlaying ? stopPlayback() : playVoiceNote(voiceNote)}
          >
            <Ionicons
              name={isPlaying ? 'pause' : 'play'}
              size={20}
              color="#2e7d32"
            />
          </TouchableOpacity>
          
          <View style={styles.audioInfo}>
            <Text style={styles.audioDuration}>
              {isPlaying ? formatPlaybackTime() : formatDuration(voiceNote.duration)}
            </Text>
            <Text style={styles.audioDate}>
              {voiceNote.createdAt.toLocaleDateString()} {voiceNote.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>

          {/* Progress bar for playing audio */}
          {isPlaying && playbackStatus?.isLoaded && (
            <View style={styles.progressContainer}>
              <View
                style={[
                  styles.progressBar,
                  {
                    width: `${(playbackStatus.positionMillis / playbackStatus.durationMillis) * 100}%`,
                  },
                ]}
              />
            </View>
          )}
        </View>

        {/* Transcription */}
        {voiceNote.transcription && (
          <View style={styles.transcriptionContainer}>
            <View style={styles.transcriptionHeader}>
              <Text style={styles.transcriptionLabel}>Transcription:</Text>
              <View style={styles.transcriptionActions}>
                <TouchableOpacity
                  onPress={() => handleEditTranscription(voiceNote)}
                  style={styles.actionButton}
                >
                  <Ionicons name="create-outline" size={16} color="#666" />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => shareTranscription(voiceNote.transcription)}
                  style={styles.actionButton}
                >
                  <Ionicons name="share-outline" size={16} color="#666" />
                </TouchableOpacity>
              </View>
            </View>
            <Text style={styles.transcriptionText}>{voiceNote.transcription}</Text>
          </View>
        )}

        {/* Actions */}
        <View style={styles.voiceNoteActions}>
          <TouchableOpacity
            onPress={() => confirmDeleteVoiceNote(voiceNote)}
            style={styles.deleteButton}
          >
            <Ionicons name="trash-outline" size={16} color="#e53e3e" />
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.sectionTitle}>Voice Notes</Text>
        <TouchableOpacity style={styles.addButton} onPress={onAddVoiceNote}>
          <Ionicons name="mic" size={20} color="#2e7d32" />
          <Text style={styles.addButtonText}>Add Voice Note</Text>
        </TouchableOpacity>
      </View>

      {voiceNotes.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="mic-outline" size={48} color="#ccc" />
          <Text style={styles.emptyText}>No voice notes yet</Text>
          <Text style={styles.emptySubText}>
            Tap "Add Voice Note" to record your first voice note
          </Text>
        </View>
      ) : (
        <ScrollView style={styles.voiceNotesList} showsVerticalScrollIndicator={false}>
          {voiceNotes.map(renderVoiceNote)}
        </ScrollView>
      )}

      {/* Transcription Edit Modal */}
      <Modal
        visible={editingTranscription !== null}
        transparent
        animationType="slide"
      >
        <View style={styles.modalOverlay}>
          <View style={styles.editModal}>
            <View style={styles.editHeader}>
              <Text style={styles.editTitle}>Edit Transcription</Text>
              <TouchableOpacity onPress={cancelTranscriptionEdit}>
                <Ionicons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>
            
            <TextInput
              style={styles.editInput}
              value={editedText}
              onChangeText={setEditedText}
              multiline
              placeholder="Enter transcription..."
              textAlignVertical="top"
            />
            
            <View style={styles.editActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={cancelTranscriptionEdit}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveButton}
                onPress={saveTranscriptionEdit}
              >
                <Text style={styles.saveButtonText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#e8f5e8',
  },
  addButtonText: {
    marginLeft: 6,
    fontSize: 14,
    color: '#2e7d32',
    fontWeight: '500',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
  },
  emptyText: {
    fontSize: 16,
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
  voiceNotesList: {
    maxHeight: 400,
  },
  voiceNoteItem: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  audioControls: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  playButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#e8f5e8',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  audioInfo: {
    flex: 1,
  },
  audioDuration: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  audioDate: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  progressContainer: {
    height: 4,
    backgroundColor: '#e0e0e0',
    borderRadius: 2,
    marginTop: 8,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#2e7d32',
  },
  transcriptionContainer: {
    marginTop: 8,
    padding: 12,
    backgroundColor: '#fff',
    borderRadius: 8,
  },
  transcriptionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  transcriptionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    textTransform: 'uppercase',
  },
  transcriptionActions: {
    flexDirection: 'row',
  },
  actionButton: {
    padding: 4,
    marginLeft: 8,
  },
  transcriptionText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#333',
  },
  voiceNoteActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  deleteButtonText: {
    marginLeft: 4,
    fontSize: 12,
    color: '#e53e3e',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  editModal: {
    backgroundColor: '#fff',
    borderRadius: 12,
    width: '100%',
    maxHeight: '80%',
  },
  editHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  editTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  editInput: {
    padding: 16,
    minHeight: 150,
    fontSize: 16,
    color: '#333',
    textAlignVertical: 'top',
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  cancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 12,
  },
  cancelButtonText: {
    color: '#666',
    fontSize: 16,
  },
  saveButton: {
    backgroundColor: '#2e7d32',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default VoiceNoteManager;