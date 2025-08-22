import { SpeechClient } from '@google-cloud/speech';
import { TextAnalyticsClient } from '@azure/ai-text-analytics';
import AWS from 'aws-sdk';
import fs from 'fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/environment';
import { logger } from '../utils/logger';
import { getStorageProvider } from '../config/storage';
import { CacheService } from '../config/redis';
import { prisma } from '../config/database';

export interface TranscriptionRequest {
  audioFileUrl: string;
  userId: string;
  language?: string;
  provider?: 'google' | 'azure' | 'aws';
  enhancedAccuracy?: boolean;
  speakerDiarization?: boolean;
  customVocabulary?: string[];
  noteId?: string;
}

export interface TranscriptionResult {
  id: string;
  text: string;
  confidence: number;
  language: string;
  duration: number;
  wordCount: number;
  speakers?: Array<{
    speaker: string;
    text: string;
    startTime: number;
    endTime: number;
  }>;
  words?: Array<{
    word: string;
    startTime: number;
    endTime: number;
    confidence: number;
  }>;
  provider: string;
  processingTime: number;
  status: 'processing' | 'completed' | 'failed';
  error?: string;
  metadata?: {
    audioFormat: string;
    sampleRate: number;
    channels: number;
    bitRate: number;
  };
}

export interface TranscriptionJob {
  id: string;
  userId: string;
  noteId?: string;
  audioFileUrl: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  provider: string;
  language: string;
  options: any;
  result?: TranscriptionResult;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
}

class TranscriptionService {
  private googleClient: SpeechClient | null = null;
  private azureClient: TextAnalyticsClient | null = null;
  private awsTranscribe: AWS.TranscribeService | null = null;
  private cache: CacheService;
  private processingJobs: Map<string, NodeJS.Timeout> = new Map();

  constructor() {
    this.cache = CacheService.getInstance();
    this.initializeProviders();
  }

  private initializeProviders(): void {
    try {
      // Initialize Google Speech-to-Text
      if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        this.googleClient = new SpeechClient({
          keyFilename: process.env.GOOGLE_APPLICATION_CREDENTIALS,
        });
        logger.info('Google Speech-to-Text client initialized');
      }

      // Initialize Azure Speech Services
      if (process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION) {
        this.azureClient = new TextAnalyticsClient(
          process.env.AZURE_SPEECH_ENDPOINT || `https://${process.env.AZURE_SPEECH_REGION}.api.cognitive.microsoft.com`,
          { key: process.env.AZURE_SPEECH_KEY! }
        );
        logger.info('Azure Speech Services client initialized');
      }

      // Initialize AWS Transcribe
      if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
        AWS.config.update({
          accessKeyId: process.env.AWS_ACCESS_KEY_ID,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
          region: process.env.AWS_REGION || 'us-east-1',
        });
        this.awsTranscribe = new AWS.TranscribeService();
        logger.info('AWS Transcribe client initialized');
      }
    } catch (error) {
      logger.error('Failed to initialize transcription providers:', error);
    }
  }

  async transcribeAudio(request: TranscriptionRequest): Promise<string> {
    const jobId = uuidv4();
    const startTime = Date.now();

    logger.info(`Starting transcription job ${jobId}`, {
      userId: request.userId,
      provider: request.provider,
      language: request.language,
    });

    try {
      // Create transcription job record
      await this.createTranscriptionJob(jobId, request);

      // Choose provider based on availability and preference
      const provider = this.selectBestProvider(request.provider);
      
      // Start transcription
      const result = await this.processTranscription(jobId, request, provider);
      
      // Update job with result
      await this.updateTranscriptionJob(jobId, {
        status: 'completed',
        result,
        completedAt: new Date(),
      });

      // Cache result for future use
      await this.cacheTranscriptionResult(request.audioFileUrl, result);

      // Emit real-time update
      this.emitTranscriptionUpdate(request.userId, jobId, result);

      logger.info(`Transcription completed for job ${jobId}`, {
        processingTime: Date.now() - startTime,
        wordCount: result.wordCount,
        confidence: result.confidence,
      });

      return jobId;

    } catch (error) {
      logger.error(`Transcription failed for job ${jobId}:`, error);
      
      await this.updateTranscriptionJob(jobId, {
        status: 'failed',
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      // Emit error update
      this.emitTranscriptionError(request.userId, jobId, error);
      
      throw error;
    }
  }

  private async processTranscription(
    jobId: string,
    request: TranscriptionRequest,
    provider: 'google' | 'azure' | 'aws'
  ): Promise<TranscriptionResult> {
    const startTime = Date.now();

    // Check cache first
    const cachedResult = await this.getCachedTranscription(request.audioFileUrl);
    if (cachedResult) {
      logger.info(`Using cached transcription for job ${jobId}`);
      return cachedResult;
    }

    // Download audio file
    const audioBuffer = await this.downloadAudioFile(request.audioFileUrl);
    const audioMetadata = await this.analyzeAudioFile(audioBuffer);

    // Update job status
    await this.updateTranscriptionJob(jobId, { status: 'processing' });
    this.emitTranscriptionUpdate(request.userId, jobId, { status: 'processing' });

    let result: TranscriptionResult;

    switch (provider) {
      case 'google':
        result = await this.transcribeWithGoogle(jobId, audioBuffer, request, audioMetadata);
        break;
      case 'azure':
        result = await this.transcribeWithAzure(jobId, audioBuffer, request, audioMetadata);
        break;
      case 'aws':
        result = await this.transcribeWithAWS(jobId, audioBuffer, request, audioMetadata);
        break;
      default:
        throw new Error(`Unsupported transcription provider: ${provider}`);
    }

    result.processingTime = Date.now() - startTime;
    result.metadata = audioMetadata;
    
    return result;
  }

  private async transcribeWithGoogle(
    jobId: string,
    audioBuffer: Buffer,
    request: TranscriptionRequest,
    metadata: any
  ): Promise<TranscriptionResult> {
    if (!this.googleClient) {
      throw new Error('Google Speech client not initialized');
    }

    const audio = {
      content: audioBuffer.toString('base64'),
    };

    const config = {
      encoding: this.getGoogleAudioEncoding(metadata.format),
      sampleRateHertz: metadata.sampleRate,
      languageCode: request.language || 'en-US',
      enableAutomaticPunctuation: true,
      enableWordTimeOffsets: true,
      enableWordConfidence: true,
      ...(request.speakerDiarization && {
        enableSpeakerDiarization: true,
        diarizationSpeakerCount: 2,
      }),
      ...(request.customVocabulary && {
        speechContexts: [{
          phrases: request.customVocabulary,
        }],
      }),
    };

    const [response] = await this.googleClient.recognize({
      audio,
      config: config as any,
    });

    if (!response.results || response.results.length === 0) {
      throw new Error('No transcription results received from Google');
    }

    const alternatives = response.results
      .map((result: any) => result.alternatives?.[0])
      .filter(Boolean);

    const fullText = alternatives.map((alt: any) => alt?.transcript).join(' ');
    const avgConfidence = alternatives.reduce((sum: any, alt: any) => sum + (alt?.confidence || 0), 0) / alternatives.length;

    const words = alternatives.flatMap((alt: any) => 
      alt?.words?.map((word: any) => ({
        word: word.word || '',
        startTime: this.convertGoogleTime(word.startTime),
        endTime: this.convertGoogleTime(word.endTime),
        confidence: word.confidence || 0,
      })) || []
    );

    let speakers: any[] = [];
    if (request.speakerDiarization && response.results[0]?.alternatives?.[0]?.words) {
      speakers = this.extractSpeakers(response.results[0].alternatives[0].words);
    }

    return {
      id: jobId,
      text: fullText,
      confidence: avgConfidence,
      language: request.language || 'en-US',
      duration: this.calculateDuration(words),
      wordCount: words.length,
      words,
      speakers: speakers.length > 0 ? speakers : undefined,
      provider: 'google',
      processingTime: 0, // Will be set by caller
      status: 'completed',
    };
  }

  private async transcribeWithAzure(
    jobId: string,
    audioBuffer: Buffer,
    request: TranscriptionRequest,
    metadata: any
  ): Promise<TranscriptionResult> {
    // Azure implementation would go here
    // This is a simplified version - you'd use Azure Speech SDK
    throw new Error('Azure transcription not yet implemented');
  }

  private async transcribeWithAWS(
    jobId: string,
    audioBuffer: Buffer,
    request: TranscriptionRequest,
    metadata: any
  ): Promise<TranscriptionResult> {
    if (!this.awsTranscribe) {
      throw new Error('AWS Transcribe client not initialized');
    }

    // Upload audio to S3 first
    const storage = getStorageProvider();
    const { url: audioUrl } = await storage.uploadFile(
      audioBuffer,
      `transcription-${jobId}.wav`,
      'audio/wav',
      'transcription-temp'
    );

    const params = {
      TranscriptionJobName: `transcription-${jobId}`,
      LanguageCode: request.language || 'en-US',
      MediaFormat: metadata.format.toLowerCase(),
      Media: {
        MediaFileUri: audioUrl,
      },
      OutputBucketName: process.env.AWS_TRANSCRIBE_BUCKET,
      Settings: {
        ShowSpeakerLabels: request.speakerDiarization,
        MaxSpeakerLabels: request.speakerDiarization ? 2 : undefined,
        VocabularyName: request.customVocabulary ? `vocab-${jobId}` : undefined,
      },
    };

    await this.awsTranscribe.startTranscriptionJob(params).promise();

    // Poll for completion
    let jobStatus = 'IN_PROGRESS';
    let result;

    while (jobStatus === 'IN_PROGRESS') {
      await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
      
      const jobResult = await this.awsTranscribe.getTranscriptionJob({
        TranscriptionJobName: params.TranscriptionJobName,
      }).promise();
      
      jobStatus = jobResult.TranscriptionJob?.TranscriptionJobStatus || 'FAILED';
      
      if (jobStatus === 'COMPLETED') {
        // Download and parse results
        const transcript = await this.downloadAWSTranscript(
          jobResult.TranscriptionJob?.Transcript?.TranscriptFileUri!
        );
        result = this.parseAWSTranscript(transcript, jobId);
        break;
      } else if (jobStatus === 'FAILED') {
        throw new Error('AWS transcription job failed');
      }
    }

    // Cleanup
    await this.awsTranscribe.deleteTranscriptionJob({
      TranscriptionJobName: params.TranscriptionJobName,
    }).promise();

    return result!;
  }

  private selectBestProvider(preferred?: string): 'google' | 'azure' | 'aws' {
    if (preferred && this.isProviderAvailable(preferred as any)) {
      return preferred as any;
    }

    // Prefer Google for accuracy, then AWS for speed, then Azure
    if (this.googleClient) return 'google';
    if (this.awsTranscribe) return 'aws';
    if (this.azureClient) return 'azure';

    throw new Error('No transcription providers available');
  }

  private isProviderAvailable(provider: 'google' | 'azure' | 'aws'): boolean {
    switch (provider) {
      case 'google': return !!this.googleClient;
      case 'azure': return !!this.azureClient;
      case 'aws': return !!this.awsTranscribe;
      default: return false;
    }
  }

  private async downloadAudioFile(url: string): Promise<Buffer> {
    // Implementation depends on where the file is stored
    if (url.startsWith('http')) {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to download audio file: ${response.statusText}`);
      }
      return Buffer.from(await response.arrayBuffer());
    } else {
      // Local file
      return await fs.readFile(url);
    }
  }

  private async analyzeAudioFile(buffer: Buffer): Promise<any> {
    // Simple audio metadata extraction
    // In production, you'd use a library like ffprobe
    return {
      format: 'wav', // Detected format
      sampleRate: 16000, // Detected sample rate
      channels: 1, // Mono/stereo
      bitRate: 16, // Bit depth
      duration: 0, // Duration in seconds
    };
  }

  private getGoogleAudioEncoding(format: string): any {
    const encodingMap: Record<string, any> = {
      'wav': 'LINEAR16',
      'mp3': 'MP3',
      'flac': 'FLAC',
      'ogg': 'OGG_OPUS',
      'webm': 'WEBM_OPUS',
    };
    return encodingMap[format.toLowerCase()] || 'LINEAR16';
  }

  private convertGoogleTime(timeObj: any): number {
    if (!timeObj) return 0;
    return (parseInt(timeObj.seconds) || 0) + (parseInt(timeObj.nanos) || 0) / 1e9;
  }

  private extractSpeakers(words: any[]): any[] {
    const speakers: any[] = [];
    let currentSpeaker = null;
    let currentText = '';
    let startTime = 0;

    for (const word of words) {
      if (word.speakerTag !== currentSpeaker) {
        if (currentSpeaker !== null && currentText) {
          speakers.push({
            speaker: `Speaker ${currentSpeaker}`,
            text: currentText.trim(),
            startTime,
            endTime: this.convertGoogleTime(word.startTime),
          });
        }
        currentSpeaker = word.speakerTag;
        currentText = word.word;
        startTime = this.convertGoogleTime(word.startTime);
      } else {
        currentText += ' ' + word.word;
      }
    }

    // Add final speaker
    if (currentSpeaker !== null && currentText) {
      speakers.push({
        speaker: `Speaker ${currentSpeaker}`,
        text: currentText.trim(),
        startTime,
        endTime: this.convertGoogleTime(words[words.length - 1].endTime),
      });
    }

    return speakers;
  }

  private calculateDuration(words: any[]): number {
    if (words.length === 0) return 0;
    return words[words.length - 1].endTime - words[0].startTime;
  }

  private async downloadAWSTranscript(url: string): Promise<any> {
    const response = await fetch(url);
    return await response.json();
  }

  private parseAWSTranscript(transcript: any, jobId: string): TranscriptionResult {
    const results = transcript.results;
    const fullText = results.transcripts[0].transcript;
    
    const words = results.items
      .filter((item: any) => item.type === 'pronunciation')
      .map((item: any) => ({
        word: item.alternatives[0].content,
        startTime: parseFloat(item.start_time),
        endTime: parseFloat(item.end_time),
        confidence: parseFloat(item.alternatives[0].confidence),
      }));

    const avgConfidence = words.reduce((sum: number, word: any) => sum + word.confidence, 0) / words.length;

    return {
      id: jobId,
      text: fullText,
      confidence: avgConfidence,
      language: 'en-US', // AWS doesn't return detected language easily
      duration: this.calculateDuration(words),
      wordCount: words.length,
      words,
      provider: 'aws',
      processingTime: 0,
      status: 'completed',
    };
  }

  // Database operations
  private async createTranscriptionJob(jobId: string, request: TranscriptionRequest): Promise<void> {
    await prisma.transcriptionJob.create({
      data: {
        id: jobId,
        userId: request.userId,
        noteId: request.noteId,
        audioFileUrl: request.audioFileUrl,
        status: 'queued',
        provider: this.selectBestProvider(request.provider),
        language: request.language || 'en-US',
        options: {
          enhancedAccuracy: request.enhancedAccuracy,
          speakerDiarization: request.speakerDiarization,
          customVocabulary: request.customVocabulary,
        },
      },
    });
  }

  private async updateTranscriptionJob(jobId: string, updates: Partial<TranscriptionJob>): Promise<void> {
    await prisma.transcriptionJob.update({
      where: { id: jobId },
      data: {
        ...updates,
        result: updates.result as any,
        updatedAt: new Date(),
      },
    });
  }

  async getTranscriptionJob(jobId: string, userId: string): Promise<TranscriptionJob | null> {
    const job = await prisma.transcriptionJob.findFirst({
      where: {
        id: jobId,
        userId,
      },
    });

    return job as TranscriptionJob | null;
  }

  async getUserTranscriptionJobs(userId: string): Promise<TranscriptionJob[]> {
    const jobs = await prisma.transcriptionJob.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    // TODO: Fix the type issue with the result property
    return jobs as any;
  }

  // Caching
  private async getCachedTranscription(audioUrl: string): Promise<TranscriptionResult | null> {
    const cacheKey = `transcription:${Buffer.from(audioUrl).toString('base64')}`;
    return await this.cache.getObject<TranscriptionResult>(cacheKey);
  }

  private async cacheTranscriptionResult(audioUrl: string, result: TranscriptionResult): Promise<void> {
    const cacheKey = `transcription:${Buffer.from(audioUrl).toString('base64')}`;
    await this.cache.setObject(cacheKey, result, 24 * 60 * 60); // Cache for 24 hours
  }

  // Real-time updates (would integrate with WebSocket service)
  private emitTranscriptionUpdate(userId: string, jobId: string, update: any): void {
    // This would emit to WebSocket service
    logger.info(`Transcription update for user ${userId}, job ${jobId}:`, update);
  }

  private emitTranscriptionError(userId: string, jobId: string, error: any): void {
    // This would emit to WebSocket service
    logger.error(`Transcription error for user ${userId}, job ${jobId}:`, error);
  }

  // Cleanup and maintenance
  async cleanupOldJobs(): Promise<void> {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days ago
    
    await prisma.transcriptionJob.deleteMany({
      where: {
        createdAt: { lt: cutoff },
        status: { in: ['completed', 'failed'] },
      },
    });

    logger.info('Cleaned up old transcription jobs');
  }

  // Statistics
  async getTranscriptionStats(userId: string): Promise<{
    totalJobs: number;
    completedJobs: number;
    failedJobs: number;
    totalWords: number;
    totalDuration: number;
    averageAccuracy: number;
  }> {
    const jobs = await prisma.transcriptionJob.findMany({
      where: { userId },
    });

    const completed = jobs.filter((job: any) => job.status === 'completed');
    const failed = jobs.filter((job: any) => job.status === 'failed');
    
    const totalWords = completed.reduce((sum: any, job: any) => sum + (job.result?.wordCount || 0), 0);
    const totalDuration = completed.reduce((sum: any, job: any) => sum + (job.result?.duration || 0), 0);
    const averageAccuracy = completed.length > 0 
      ? completed.reduce((sum: any, job: any) => sum + (job.result?.confidence || 0), 0) / completed.length
      : 0;

    return {
      totalJobs: jobs.length,
      completedJobs: completed.length,
      failedJobs: failed.length,
      totalWords,
      totalDuration,
      averageAccuracy,
    };
  }
}

export const transcriptionService = new TranscriptionService();

// Cleanup job that runs periodically
if (process.env.NODE_ENV === 'production') {
  setInterval(() => {
    transcriptionService.cleanupOldJobs().catch(console.error);
  }, 24 * 60 * 60 * 1000); // Run daily
}