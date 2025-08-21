import { Request, Response } from 'express';
import multer from 'multer';
import ffmpeg from 'fluent-ffmpeg';
import path from 'path';
import fs from 'fs/promises';
import { OpenAI } from 'openai';
import { SpeechClient } from '@google-cloud/speech';
import AWS from 'aws-sdk';

// Configure storage for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/audio/');
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['audio/mpeg', 'audio/wav', 'audio/m4a', 'audio/webm'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only audio files are allowed.'), false);
    }
  },
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB limit
  },
});

interface TranscriptionProvider {
  name: string;
  transcribe(audioPath: string, options: TranscriptionOptions): Promise<TranscriptionResult>;
}

interface TranscriptionOptions {
  language?: string;
  enablePunctuation?: boolean;
  enableWordTimestamps?: boolean;
  speakerDiarization?: boolean;
  customVocabulary?: string[];
}

interface TranscriptionResult {
  text: string;
  confidence: number;
  words?: WordTimestamp[];
  speakers?: SpeakerSegment[];
  language?: string;
  processingTime: number;
}

interface WordTimestamp {
  word: string;
  startTime: number;
  endTime: number;
  confidence: number;
}

interface SpeakerSegment {
  speaker: string;
  text: string;
  startTime: number;
  endTime: number;
}

// OpenAI Whisper Provider (Best Accuracy)
class WhisperProvider implements TranscriptionProvider {
  name = 'whisper';
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  async transcribe(audioPath: string, options: TranscriptionOptions): Promise<TranscriptionResult> {
    const startTime = Date.now();

    try {
      // Convert audio to supported format if needed
      const processedAudioPath = await this.preprocessAudio(audioPath);

      const response = await this.openai.audio.transcriptions.create({
        file: await fs.readFile(processedAudioPath),
        model: 'whisper-1',
        language: options.language?.split('-')[0], // Convert 'en-US' to 'en'
        response_format: options.enableWordTimestamps ? 'verbose_json' : 'json',
        temperature: 0.2, // Lower temperature for more consistent results
      });

      const processingTime = Date.now() - startTime;

      // Clean up processed file
      if (processedAudioPath !== audioPath) {
        await fs.unlink(processedAudioPath);
      }

      return {
        text: response.text,
        confidence: 0.9, // Whisper doesn't provide confidence, assume high
        words: this.parseWordTimestamps(response),
        processingTime,
        language: response.language,
      };
    } catch (error) {
      console.error('Whisper transcription error:', error);
      throw new Error(`Whisper transcription failed: ${error.message}`);
    }
  }

  private async preprocessAudio(audioPath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const outputPath = `${audioPath}.wav`;

      ffmpeg(audioPath)
        .toFormat('wav')
        .audioChannels(1) // Mono
        .audioFrequency(16000) // 16kHz sample rate
        .on('end', () => resolve(outputPath))
        .on('error', reject)
        .save(outputPath);
    });
  }

  private parseWordTimestamps(response: any): WordTimestamp[] | undefined {
    if (response.words) {
      return response.words.map((word: any) => ({
        word: word.word,
        startTime: word.start,
        endTime: word.end,
        confidence: 1.0, // Whisper doesn't provide word-level confidence
      }));
    }
    return undefined;
  }
}

// Google Cloud Speech-to-Text Provider
class GoogleSpeechProvider implements TranscriptionProvider {
  name = 'google';
  private client: SpeechClient;

  constructor() {
    this.client = new SpeechClient({
      keyFilename: process.env.GOOGLE_APPLICATION_CREDENTIALS,
    });
  }

  async transcribe(audioPath: string, options: TranscriptionOptions): Promise<TranscriptionResult> {
    const startTime = Date.now();

    try {
      const audioBytes = await fs.readFile(audioPath);

      const request = {
        audio: { content: audioBytes.toString('base64') },
        config: {
          encoding: 'WEBM_OPUS' as const,
          sampleRateHertz: 16000,
          languageCode: options.language || 'en-US',
          enableAutomaticPunctuation: options.enablePunctuation || true,
          enableWordTimeOffsets: options.enableWordTimestamps || false,
          diarizationConfig: options.speakerDiarization ? {
            enableSpeakerDiarization: true,
            minSpeakerCount: 2,
            maxSpeakerCount: 6,
          } : undefined,
          speechContexts: options.customVocabulary ? [{
            phrases: options.customVocabulary,
            boost: 15,
          }] : undefined,
        },
      };

      const [response] = await this.client.recognize(request);
      const processingTime = Date.now() - startTime;

      if (!response.results || response.results.length === 0) {
        throw new Error('No transcription results returned');
      }

      const transcription = response.results
        .map(result => result.alternatives?.[0]?.transcript)
        .join(' ');

      const confidence = response.results[0]?.alternatives?.[0]?.confidence || 0;

      return {
        text: transcription,
        confidence,
        words: this.parseGoogleWords(response.results),
        speakers: this.parseGoogleSpeakers(response.results),
        processingTime,
      };
    } catch (error) {
      console.error('Google Speech transcription error:', error);
      throw new Error(`Google Speech transcription failed: ${error.message}`);
    }
  }

  private parseGoogleWords(results: any[]): WordTimestamp[] | undefined {
    const words: WordTimestamp[] = [];
    
    results.forEach(result => {
      result.alternatives?.[0]?.words?.forEach((word: any) => {
        words.push({
          word: word.word,
          startTime: parseFloat(word.startTime?.seconds || '0'),
          endTime: parseFloat(word.endTime?.seconds || '0'),
          confidence: word.confidence || 1.0,
        });
      });
    });

    return words.length > 0 ? words : undefined;
  }

  private parseGoogleSpeakers(results: any[]): SpeakerSegment[] | undefined {
    // Implementation for speaker diarization
    // This would parse speaker tags from Google's response
    return undefined;
  }
}

// AWS Transcribe Provider
class AWSTranscribeProvider implements TranscriptionProvider {
  name = 'aws';
  private transcribe: AWS.TranscribeService;
  private s3: AWS.S3;

  constructor() {
    this.transcribe = new AWS.TranscribeService({
      region: process.env.AWS_REGION || 'us-east-1',
    });
    this.s3 = new AWS.S3();
  }

  async transcribe(audioPath: string, options: TranscriptionOptions): Promise<TranscriptionResult> {
    const startTime = Date.now();
    const jobName = `transcription-${Date.now()}`;
    const bucketName = process.env.AWS_TRANSCRIBE_BUCKET;

    try {
      // Upload file to S3
      const audioBuffer = await fs.readFile(audioPath);
      const s3Key = `transcriptions/${jobName}.wav`;

      await this.s3.upload({
        Bucket: bucketName!,
        Key: s3Key,
        Body: audioBuffer,
        ContentType: 'audio/wav',
      }).promise();

      // Start transcription job
      await this.transcribe.startTranscriptionJob({
        TranscriptionJobName: jobName,
        LanguageCode: (options.language || 'en-US') as AWS.TranscribeService.LanguageCode,
        Media: {
          MediaFileUri: `s3://${bucketName}/${s3Key}`,
        },
        OutputBucketName: bucketName,
        Settings: {
          ShowSpeakerLabels: options.speakerDiarization,
          MaxSpeakerLabels: options.speakerDiarization ? 6 : undefined,
          VocabularyName: options.customVocabulary ? 'custom-vocab' : undefined,
        },
      }).promise();

      // Poll for completion
      const result = await this.waitForCompletion(jobName);
      const processingTime = Date.now() - startTime;

      // Clean up S3 files
      await this.s3.deleteObject({ Bucket: bucketName!, Key: s3Key }).promise();

      return {
        text: result.transcript,
        confidence: result.confidence,
        words: result.words,
        speakers: result.speakers,
        processingTime,
      };
    } catch (error) {
      console.error('AWS Transcribe error:', error);
      throw new Error(`AWS Transcribe failed: ${error.message}`);
    }
  }

  private async waitForCompletion(jobName: string): Promise<any> {
    // Implementation for polling AWS Transcribe job status
    // Returns parsed transcription result
    return { transcript: '', confidence: 0, words: [], speakers: [] };
  }
}

// Main Transcription Service
export class TranscriptionService {
  private providers: Map<string, TranscriptionProvider>;
  private defaultProvider: string;

  constructor() {
    this.providers = new Map();
    this.providers.set('whisper', new WhisperProvider());
    this.providers.set('google', new GoogleSpeechProvider());
    this.providers.set('aws', new AWSTranscribeProvider());
    this.defaultProvider = 'whisper'; // Best accuracy
  }

  async transcribeAudio(
    audioPath: string,
    options: TranscriptionOptions & { provider?: string } = {}
  ): Promise<TranscriptionResult> {
    const provider = this.providers.get(options.provider || this.defaultProvider);
    
    if (!provider) {
      throw new Error(`Provider ${options.provider} not found`);
    }

    try {
      const result = await provider.transcribe(audioPath, options);
      
      // Save transcription to database
      await this.saveTranscription(audioPath, result, provider.name);
      
      return result;
    } catch (error) {
      // Fallback to different provider if primary fails
      if (options.provider !== 'google') {
        console.log(`${provider.name} failed, trying Google as fallback`);
        const fallbackProvider = this.providers.get('google');
        if (fallbackProvider) {
          return await fallbackProvider.transcribe(audioPath, options);
        }
      }
      throw error;
    }
  }

  private async saveTranscription(audioPath: string, result: TranscriptionResult, provider: string) {
    // Save to PostgreSQL database
    const query = `
      INSERT INTO transcriptions (audio_path, text, confidence, provider, words, processing_time, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
    `;
    
    // Implementation would use your database connection
    console.log('Saving transcription to database:', {
      audioPath,
      text: result.text.substring(0, 100) + '...',
      confidence: result.confidence,
      provider,
    });
  }
}

// Express Route Handlers
const transcriptionService = new TranscriptionService();

export const transcribeAudio = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No audio file provided' });
    }

    const options: TranscriptionOptions = {
      language: req.body.language || 'en-US',
      enablePunctuation: req.body.enablePunctuation === 'true',
      enableWordTimestamps: req.body.enableWordTimestamps === 'true',
      speakerDiarization: req.body.speakerDiarization === 'true',
      customVocabulary: req.body.customVocabulary ? JSON.parse(req.body.customVocabulary) : undefined,
    };

    const result = await transcriptionService.transcribeAudio(req.file.path, options);

    // Clean up uploaded file
    await fs.unlink(req.file.path);

    res.json({
      success: true,
      transcription: result,
    });
  } catch (error) {
    console.error('Transcription error:', error);
    res.status(500).json({
      error: 'Transcription failed',
      message: error.message,
    });
  }
};

// Route setup
export const setupTranscriptionRoutes = (app: any) => {
  app.post('/api/v1/transcribe', upload.single('audio'), transcribeAudio);

  // Real-time transcription endpoint (WebSocket)
  app.ws('/api/v1/transcribe/stream', (ws: any, req: any) => {
    ws.on('message', async (data: any) => {
      try {
        // Handle real-time audio chunks
        const audioChunk = JSON.parse(data);
        
        // Process audio chunk (implementation would depend on provider)
        const partialResult = await processAudioChunk(audioChunk);
        
        ws.send(JSON.stringify({
          type: 'partial_result',
          text: partialResult.text,
          confidence: partialResult.confidence,
        }));
      } catch (error) {
        ws.send(JSON.stringify({
          type: 'error',
          message: error.message,
        }));
      }
    });
  });
};

async function processAudioChunk(audioChunk: any): Promise<{ text: string; confidence: number }> {
  // Implementation for real-time processing
  // This would use streaming APIs from providers that support it
  return { text: '', confidence: 0 };
}