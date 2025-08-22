import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Alert,
  Modal,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import Voice from '@react-native-voice/voice';
import { localDB } from '../services/localDatabase';

interface SpeechToTextProps {
  onTranscriptionComplete: (text: string, audioUri?: string) => void;
  onCancel: () => void;
  visible: boolean;
  language?: string;
  continuous?: boolean;
}

interface TranscriptionResult {
  text: string;
  confidence: number;
  isFinal: boolean;
  timestamp: number;
}

const SpeechToText: React.FC<SpeechToTextProps> = ({
  onTranscriptionComplete,
  onCancel,
  visible,
  language = 'en-US',
  continuous = false,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [transcription, setTranscription] = useState('');
  const [partialTranscription, setPartialTranscription] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [processingStatus, setProcessingStatus] = useState<'idle' | 'processing' | 'complete'>('idle');

  // Animation refs
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const levelAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    initializeVoiceRecognition();
    return () => {
      Voice.destroy().then(Voice.removeAllListeners);
    };
  }, []);

  useEffect(() => {
    if (isListening) {
      startPulseAnimation();
    } else {
      stopPulseAnimation();
    }
  }, [isListening]);

  const initializeVoiceRecognition = async () => {
    Voice.onSpeechStart = onSpeechStart;
    Voice.onSpeechRecognized = onSpeechRecognized;
    Voice.onSpeechEnd = onSpeechEnd;
    Voice.onSpeechError = onSpeechError;
    Voice.onSpeechResults = onSpeechResults;
    Voice.onSpeechPartialResults = onSpeechPartialResults;
    Voice.onSpeechVolumeChanged = onSpeechVolumeChanged;
  };

  const startPulseAnimation = () => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.2,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  };

  const stopPulseAnimation = () => {
    pulseAnim.stopAnimation();
    Animated.timing(pulseAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  };

  const startRecording = async () => {
    try {
      // Request permissions
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission denied', 'Microphone permission is required for voice notes');
        return;
      }

      // Configure audio mode
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });

      // Start audio recording
      const { recording: newRecording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      setRecording(newRecording);
      setIsRecording(true);

      // Start speech recognition
      const available = await Voice.isAvailable();
      if (available) {
        await Voice.start(language);
        setIsListening(true);
      }

      setProcessingStatus('processing');
    } catch (error) {
      console.error('Failed to start recording:', error);
      Alert.alert('Error', 'Failed to start recording. Please try again.');
    }
  };

  const stopRecording = async () => {
    try {
      setIsListening(false);
      setIsRecording(false);

      // Stop speech recognition
      try {
        await Voice.stop();
      } catch (error) {
        console.error('Error stopping voice recognition:', error);
      }

      // Stop audio recording
      if (recording) {
        await recording.stopAndUnloadAsync();
        const uri = recording.getURI();
        setAudioUri(uri);
        setRecording(null);
      }

      setProcessingStatus('complete');
    } catch (error) {
      console.error('Failed to stop recording:', error);
    }
  };

  const saveTranscription = async () => {
    const finalText = transcription.trim();
    if (!finalText && !audioUri) {
      Alert.alert('No Content', 'No speech was detected. Please try again.');
      return;
    }

    try {
      // If we have audio, save it as an attachment and queue for cloud transcription
      let savedAudioUri: string | undefined;
      
      if (audioUri) {
        // Create voice note attachment
        const voiceNote = {
          id: `voice_${Date.now()}`,
          type: 'audio' as const,
          uri: audioUri,
          name: `voice_note_${new Date().toISOString()}.m4a`,
          size: 0, // Will be calculated
          mimeType: 'audio/m4a',
          createdAt: new Date(),
        };

        // Queue for cloud transcription enhancement
        await queueCloudTranscription(audioUri, finalText, language);
        savedAudioUri = audioUri;
      }

      onTranscriptionComplete(finalText, savedAudioUri);
      resetState();
    } catch (error) {
      console.error('Failed to save transcription:', error);
      Alert.alert('Error', 'Failed to save transcription. Please try again.');
    }
  };

  const queueCloudTranscription = async (audioPath: string, localText: string, lang: string) => {
    try {
      // Add to sync queue for cloud processing
      await localDB.database.transaction((tx) => {
        tx.executeSql(
          `INSERT INTO sync_queue (operation, entity_type, entity_id, entity_data, created_at)
           VALUES (?, ?, ?, ?, ?)`,
          [
            'transcribe',
            'audio',
            `audio_${Date.now()}`,
            JSON.stringify({
              audioPath,
              localTranscription: localText,
              language: lang,
              timestamp: Date.now(),
            }),
            Date.now(),
          ]
        );
      });
    } catch (error) {
      console.error('Failed to queue cloud transcription:', error);
    }
  };

  const resetState = () => {
    setTranscription('');
    setPartialTranscription('');
    setAudioLevel(0);
    setAudioUri(null);
    setProcessingStatus('idle');
  };

  const handleCancel = () => {
    if (isListening || isRecording) {
      stopRecording();
    }
    resetState();
    onCancel();
  };

  // Voice recognition event handlers
  const onSpeechStart = () => {
    console.log('Speech recognition started');
  };

  const onSpeechRecognized = () => {
    console.log('Speech recognized');
  };

  const onSpeechEnd = () => {
    console.log('Speech recognition ended');
    if (continuous && isListening) {
      // Restart recognition for continuous listening
      setTimeout(() => {
        if (isListening) {
          Voice.start(language);
        }
      }, 100);
    }
  };

  const onSpeechError = (error: any) => {
    console.error('Speech recognition error:', error);
    // Don't show error for common interruptions
    if (error.error?.code !== '7' && error.error?.message !== 'No speech input') {
      Alert.alert('Recognition Error', 'Speech recognition encountered an error. Please try again.');
    }
  };

  const onSpeechResults = (event: any) => {
    const result = event.value?.[0] || '';
    if (result) {
      setTranscription(prev => {
        const newText = prev ? `${prev} ${result}` : result;
        return newText;
      });
      setPartialTranscription('');
    }
  };

  const onSpeechPartialResults = (event: any) => {
    const partial = event.value?.[0] || '';
    setPartialTranscription(partial);
  };

  const onSpeechVolumeChanged = (event: any) => {
    const volume = event.value || 0;
    setAudioLevel(volume);
    
    // Animate volume level
    Animated.timing(levelAnim, {
      toValue: Math.min(volume / 10, 1),
      duration: 100,
      useNativeDriver: false,
    }).start();
  };

  const renderRecordingUI = () => (
    <View style={styles.recordingContainer}>
      <View style={styles.visualizer}>
        <Animated.View
          style={[
            styles.microphoneButton,
            {
              transform: [{ scale: pulseAnim }],
              backgroundColor: isListening ? '#e53e3e' : '#2e7d32',
            },
          ]}
        >
          <Ionicons
            name={isListening ? 'mic' : 'mic-off'}
            size={32}
            color="#fff"
          />
        </Animated.View>
        
        {/* Audio level indicator */}
        <Animated.View
          style={[
            styles.audioLevel,
            {
              height: levelAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [4, 40],
              }),
            },
          ]}
        />
      </View>

      {/* Live transcription display */}
      <View style={styles.transcriptionContainer}>
        <ScrollView style={styles.transcriptionScroll} showsVerticalScrollIndicator={false}>
          <Text style={styles.transcriptionText}>
            {transcription}
            {partialTranscription && (
              <Text style={styles.partialText}> {partialTranscription}</Text>
            )}
          </Text>
        </ScrollView>
      </View>

      {/* Control buttons */}
      <View style={styles.controlsContainer}>
        <TouchableOpacity style={styles.cancelButton} onPress={handleCancel}>
          <Ionicons name="close" size={24} color="#666" />
          <Text style={styles.buttonText}>Cancel</Text>
        </TouchableOpacity>

        {!isListening ? (
          <TouchableOpacity style={styles.startButton} onPress={startRecording}>
            <Ionicons name="mic" size={24} color="#fff" />
            <Text style={styles.startButtonText}>Start Recording</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.stopButton} onPress={stopRecording}>
            <Ionicons name="stop" size={24} color="#fff" />
            <Text style={styles.stopButtonText}>Stop</Text>
          </TouchableOpacity>
        )}

        {processingStatus === 'complete' && (transcription || audioUri) && (
          <TouchableOpacity style={styles.saveButton} onPress={saveTranscription}>
            <Ionicons name="checkmark" size={24} color="#fff" />
            <Text style={styles.saveButtonText}>Save</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleCancel}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Voice Note</Text>
          <TouchableOpacity onPress={handleCancel}>
            <Ionicons name="close" size={24} color="#333" />
          </TouchableOpacity>
        </View>
        {renderRecordingUI()}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  recordingContainer: {
    flex: 1,
    padding: 20,
    justifyContent: 'space-between',
  },
  visualizer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  microphoneButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  audioLevel: {
    width: 4,
    backgroundColor: '#2e7d32',
    borderRadius: 2,
  },
  transcriptionContainer: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginVertical: 20,
    maxHeight: 200,
  },
  transcriptionScroll: {
    flex: 1,
  },
  transcriptionText: {
    fontSize: 16,
    lineHeight: 24,
    color: '#333',
  },
  partialText: {
    color: '#666',
    fontStyle: 'italic',
  },
  controlsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 20,
  },
  cancelButton: {
    alignItems: 'center',
    padding: 12,
  },
  startButton: {
    backgroundColor: '#2e7d32',
    borderRadius: 25,
    paddingHorizontal: 24,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  stopButton: {
    backgroundColor: '#e53e3e',
    borderRadius: 25,
    paddingHorizontal: 24,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  saveButton: {
    backgroundColor: '#1976d2',
    borderRadius: 25,
    paddingHorizontal: 24,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  buttonText: {
    marginTop: 4,
    fontSize: 12,
    color: '#666',
  },
  startButtonText: {
    marginLeft: 8,
    fontSize: 16,
    color: '#fff',
    fontWeight: '600',
  },
  stopButtonText: {
    marginLeft: 8,
    fontSize: 16,
    color: '#fff',
    fontWeight: '600',
  },
  saveButtonText: {
    marginLeft: 8,
    fontSize: 16,
    color: '#fff',
    fontWeight: '600',
  },
});

export default SpeechToText;