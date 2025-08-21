import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { localDB } from './localDatabase';

interface VoiceNoteSync {
  id: string;
  noteId: string;
  localAudioPath: string;
  localTranscription: string;
  cloudTranscription?: string;
  language: string;
  status: 'pending' | 'uploading' | 'transcribing' | 'completed' | 'failed';
  retryCount: number;
  createdAt: Date;
  updatedAt: Date;
}

interface TranscriptionResponse {
  success: boolean;
  transcription?: {
    text: string;
    confidence: number;
    words?: Array<{
      word: string;
      startTime: number;
      endTime: number;
      confidence: number;
    }>;
    language?: string;
    processingTime: number;
  };
  error?: string;
}

export class SpeechSyncService {
  private static instance: SpeechSyncService;
  private baseURL = 'https://your-api-server.com/api/v1';
  private isProcessing = false;
  private processingQueue: VoiceNoteSync[] = [];

  private constructor() {
    this.startBackgroundSync();
  }

  public static getInstance(): SpeechSyncService {
    if (!SpeechSyncService.instance) {
      SpeechSyncService.instance = new SpeechSyncService();
    }
    return SpeechSyncService.instance;
  }

  // Queue voice note for cloud transcription
  async queueVoiceNote(
    noteId: string,
    audioPath: string,
    localTranscription: string,
    language: string = 'en-US'
  ): Promise<void> {
    const voiceNoteSync: VoiceNoteSync = {
      id: `voice_sync_${Date.now()}`,
      noteId,
      localAudioPath: audioPath,
      localTranscription,
      language,
      status: 'pending',
      retryCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Save to local database
    await localDB.database.transaction((tx) => {
      tx.executeSql(
        `INSERT INTO sync_queue (operation, entity_type, entity_id, entity_data, created_at, status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          'transcribe',
          'voice_note',
          voiceNoteSync.id,
          JSON.stringify(voiceNoteSync),
          Date.now(),
          'pending'
        ]
      );
    });

    // Trigger immediate processing if online
    if (await this.isOnline()) {
      this.processQueue();
    }
  }

  // Start background sync process
  private startBackgroundSync(): void {
    // Process queue every 30 seconds
    setInterval(() => {
      this.processQueue();
    }, 30000);

    // Also process when app comes to foreground
    // This would be integrated with app state changes
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessing || !(await this.isOnline())) {
      return;
    }

    this.isProcessing = true;

    try {
      const pendingItems = await this.getPendingVoiceNotes();
      
      for (const item of pendingItems) {
        try {
          await this.processVoiceNote(item);
        } catch (error) {
          console.error(`Failed to process voice note ${item.id}:`, error);
          await this.handleProcessingError(item, error);
        }
      }
    } finally {
      this.isProcessing = false;
    }
  }

  private async getPendingVoiceNotes(): Promise<VoiceNoteSync[]> {
    return new Promise((resolve, reject) => {
      localDB.database.transaction(
        (tx) => {
          tx.executeSql(
            `SELECT * FROM sync_queue 
             WHERE entity_type = 'voice_note' 
             AND status IN ('pending', 'failed')
             AND retry_count < 3
             ORDER BY created_at ASC
             LIMIT 5`,
            [],
            (_, result) => {
              const items: VoiceNoteSync[] = [];
              for (let i = 0; i < result.rows.length; i++) {
                const row = result.rows.item(i);
                items.push(JSON.parse(row.entity_data));
              }
              resolve(items);
            }
          );
        },
        (error) => reject(error)
      );
    });
  }

  private async processVoiceNote(voiceNote: VoiceNoteSync): Promise<void> {
    console.log(`🎤 Processing voice note ${voiceNote.id}`);

    try {
      // Update status to uploading
      await this.updateVoiceNoteStatus(voiceNote.id, 'uploading');

      // Upload audio file
      const uploadedUrl = await this.uploadAudioFile(voiceNote.localAudioPath);

      // Update status to transcribing
      await this.updateVoiceNoteStatus(voiceNote.id, 'transcribing');

      // Request transcription
      const transcriptionResult = await this.requestTranscription(
        uploadedUrl,
        voiceNote.language,
        voiceNote.localTranscription
      );

      if (transcriptionResult.success && transcriptionResult.transcription) {
        // Save enhanced transcription
        await this.saveEnhancedTranscription(
          voiceNote.noteId,
          transcriptionResult.transcription
        );

        // Update status to completed
        await this.updateVoiceNoteStatus(voiceNote.id, 'completed');

        console.log(`✅ Voice note ${voiceNote.id} processed successfully`);
      } else {
        throw new Error(transcriptionResult.error || 'Transcription failed');
      }
    } catch (error) {
      await this.updateVoiceNoteStatus(voiceNote.id, 'failed');
      throw error;
    }
  }

  private async uploadAudioFile(localPath: string): Promise<string> {
    try {
      // Get file info
      const fileInfo = await FileSystem.getInfoAsync(localPath);
      if (!fileInfo.exists) {
        throw new Error('Audio file not found');
      }

      // Read file as base64
      const audioData = await FileSystem.readAsStringAsync(localPath, {
        encoding: FileSystem.EncodingType.Base64,
      });

      // Request upload URL
      const authToken = await AsyncStorage.getItem('authToken');
      const uploadResponse = await fetch(`${this.baseURL}/transcribe/upload-url`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          filename: localPath.split('/').pop(),
          contentType: 'audio/m4a',
          size: fileInfo.size,
        }),
      });

      if (!uploadResponse.ok) {
        throw new Error(`Upload URL request failed: ${uploadResponse.status}`);
      }

      const { uploadUrl, fileUrl } = await uploadResponse.json();

      // Upload file to cloud storage
      const uploadResult = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'audio/m4a',
        },
        body: audioData,
      });

      if (!uploadResult.ok) {
        throw new Error(`File upload failed: ${uploadResult.status}`);
      }

      return fileUrl;
    } catch (error) {
      console.error('Audio upload error:', error);
      throw new Error(`Failed to upload audio: ${error.message}`);
    }
  }

  private async requestTranscription(
    audioUrl: string,
    language: string,
    localTranscription: string
  ): Promise<TranscriptionResponse> {
    try {
      const authToken = await AsyncStorage.getItem('authToken');
      
      const response = await fetch(`${this.baseURL}/transcribe/enhance`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          audioUrl,
          language,
          localTranscription, // Send local transcription for comparison/enhancement
          options: {
            enablePunctuation: true,
            enableWordTimestamps: true,
            provider: 'whisper', // Use best provider
          },
        }),
      });

      if (!response.ok) {
        throw new Error(`Transcription request failed: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Transcription request error:', error);
      throw new Error(`Transcription request failed: ${error.message}`);
    }
  }

  private async saveEnhancedTranscription(
    noteId: string,
    transcription: any
  ): Promise<void> {
    try {
      // Update note with enhanced transcription
      await localDB.database.transaction((tx) => {
        tx.executeSql(
          `UPDATE notes SET 
           content = CASE 
             WHEN content = '' OR content IS NULL 
             THEN ? 
             ELSE content || '\n\n' || ? 
           END,
           content_plain = CASE 
             WHEN content_plain = '' OR content_plain IS NULL 
             THEN ? 
             ELSE content_plain || '\n\n' || ? 
           END,
           updated_at = ?,
           needs_sync = 1
           WHERE id = ?`,
          [
            transcription.text,
            transcription.text,
            transcription.text,
            transcription.text,
            Date.now(),
            noteId,
          ]
        );
      });

      // Save detailed transcription metadata
      await this.saveTranscriptionMetadata(noteId, transcription);

      console.log(`💾 Enhanced transcription saved for note ${noteId}`);
    } catch (error) {
      console.error('Failed to save enhanced transcription:', error);
      throw error;
    }
  }

  private async saveTranscriptionMetadata(noteId: string, transcription: any): Promise<void> {
    const metadata = {
      confidence: transcription.confidence,
      words: transcription.words,
      language: transcription.language,
      processingTime: transcription.processingTime,
      provider: 'whisper',
      enhancedAt: new Date().toISOString(),
    };

    // Save to a metadata table or as JSON in notes table
    await localDB.database.transaction((tx) => {
      tx.executeSql(
        `INSERT OR REPLACE INTO user_preferences (key, value, updated_at)
         VALUES (?, ?, ?)`,
        [
          `transcription_meta_${noteId}`,
          JSON.stringify(metadata),
          Date.now(),
        ]
      );
    });
  }

  private async updateVoiceNoteStatus(voiceNoteId: string, status: string): Promise<void> {
    await localDB.database.transaction((tx) => {
      tx.executeSql(
        'UPDATE sync_queue SET status = ?, updated_at = ? WHERE entity_id = ?',
        [status, Date.now(), voiceNoteId]
      );
    });
  }

  private async handleProcessingError(voiceNote: VoiceNoteSync, error: any): Promise<void> {
    const newRetryCount = voiceNote.retryCount + 1;
    
    await localDB.database.transaction((tx) => {
      tx.executeSql(
        `UPDATE sync_queue SET 
         retry_count = ?, 
         status = ?,
         updated_at = ?,
         entity_data = ?
         WHERE entity_id = ?`,
        [
          newRetryCount,
          newRetryCount >= 3 ? 'failed' : 'pending',
          Date.now(),
          JSON.stringify({ ...voiceNote, retryCount: newRetryCount }),
          voiceNote.id,
        ]
      );
    });

    console.error(`❌ Voice note processing failed (attempt ${newRetryCount}/3):`, error.message);
  }

  // Get transcription status for a note
  async getTranscriptionStatus(noteId: string): Promise<{
    status: string;
    progress?: number;
    error?: string;
  }> {
    return new Promise((resolve) => {
      localDB.database.transaction((tx) => {
        tx.executeSql(
          `SELECT * FROM sync_queue 
           WHERE entity_type = 'voice_note' 
           AND JSON_EXTRACT(entity_data, '$.noteId') = ?
           ORDER BY created_at DESC
           LIMIT 1`,
          [noteId],
          (_, result) => {
            if (result.rows.length > 0) {
              const row = result.rows.item(0);
              resolve({
                status: row.status,
                progress: this.getProgressForStatus(row.status),
              });
            } else {
              resolve({ status: 'none' });
            }
          }
        );
      });
    });
  }

  private getProgressForStatus(status: string): number {
    switch (status) {
      case 'pending': return 0;
      case 'uploading': return 25;
      case 'transcribing': return 75;
      case 'completed': return 100;
      case 'failed': return 0;
      default: return 0;
    }
  }

  // Utility methods
  private async isOnline(): Promise<boolean> {
    // Implementation would check network connectivity
    // For now, return true
    return true;
  }

  // Force sync all pending voice notes
  async forceSyncAll(): Promise<void> {
    console.log('🔄 Force syncing all voice notes...');
    await this.processQueue();
  }

  // Get sync statistics
  async getSyncStats(): Promise<{
    pending: number;
    completed: number;
    failed: number;
  }> {
    return new Promise((resolve) => {
      localDB.database.transaction((tx) => {
        tx.executeSql(
          `SELECT 
             COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
             COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed,
             COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed
           FROM sync_queue 
           WHERE entity_type = 'voice_note'`,
          [],
          (_, result) => {
            const row = result.rows.item(0);
            resolve({
              pending: row.pending || 0,
              completed: row.completed || 0,
              failed: row.failed || 0,
            });
          }
        );
      });
    });
  }
}

export const speechSyncService = SpeechSyncService.getInstance();