import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DrawingCanvas from './DrawingCanvas';
import * as FileSystem from 'expo-file-system';

interface Stroke {
  id: string;
  points: Array<{
    x: number;
    y: number;
    pressure?: number;
    timestamp: number;
  }>;
  color: string;
  width: number;
  tool: string;
  opacity: number;
}

interface Shape {
  id: string;
  type: 'rectangle' | 'circle' | 'line' | 'arrow';
  startPoint: { x: number; y: number; timestamp: number };
  endPoint: { x: number; y: number; timestamp: number };
  color: string;
  width: number;
  opacity: number;
}

interface HandwritingRecognitionProps {
  onTextRecognized: (text: string, drawingData?: { strokes: Stroke[]; shapes: Shape[] }) => void;
  onCancel: () => void;
  visible: boolean;
  language?: string;
}

interface RecognitionResult {
  text: string;
  confidence: number;
  alternatives?: string[];
  boundingBoxes?: Array<{
    text: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
}

const HandwritingRecognition: React.FC<HandwritingRecognitionProps> = ({
  onTextRecognized,
  onCancel,
  visible,
  language = 'en',
}) => {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recognizedText, setRecognizedText] = useState('');
  const [confidence, setConfidence] = useState(0);
  const [alternatives, setAlternatives] = useState<string[]>([]);

  useEffect(() => {
    if (!visible) {
      setStrokes([]);
      setShapes([]);
      setRecognizedText('');
      setConfidence(0);
      setAlternatives([]);
    }
  }, [visible]);

  // Auto-recognize when user stops drawing
  useEffect(() => {
    if (strokes.length > 0) {
      const timeoutId = setTimeout(() => {
        recognizeHandwriting();
      }, 1500); // Wait 1.5 seconds after last stroke

      return () => clearTimeout(timeoutId);
    }
  }, [strokes]);

  const handleStrokesChange = (newStrokes: Stroke[], newShapes: Shape[]) => {
    setStrokes(newStrokes);
    setShapes(newShapes);
  };

  const recognizeHandwriting = async () => {
    if (strokes.length === 0) return;

    setIsProcessing(true);
    
    try {
      // Convert strokes to recognition format
      const inkData = convertStrokesToInkData(strokes);
      
      // Call recognition service
      const result = await callHandwritingRecognitionAPI(inkData, language);
      
      setRecognizedText(result.text);
      setConfidence(result.confidence);
      setAlternatives(result.alternatives || []);
      
    } catch (error) {
      console.error('Handwriting recognition error:', error);
      // Fallback to local processing
      await fallbackRecognition();
    } finally {
      setIsProcessing(false);
    }
  };

  const convertStrokesToInkData = (strokes: Stroke[]) => {
    return strokes.map(stroke => ({
      id: stroke.id,
      points: stroke.points.map(point => ({
        x: point.x,
        y: point.y,
        t: point.timestamp,
      })),
    }));
  };

  const callHandwritingRecognitionAPI = async (inkData: any, language: string): Promise<RecognitionResult> => {
    // This would call a real handwriting recognition service
    // For demo purposes, we'll simulate the API call
    
    const response = await fetch('https://your-api-server.com/api/v1/handwriting/recognize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ink: inkData,
        language,
        options: {
          enableShapeRecognition: true,
          enableTextRecognition: true,
          includeAlternatives: true,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Recognition failed: ${response.status}`);
    }

    return await response.json();
  };

  const fallbackRecognition = async () => {
    // Simple pattern-based recognition for basic shapes and characters
    const recognizedText = performSimpleRecognition(strokes);
    setRecognizedText(recognizedText);
    setConfidence(0.6); // Lower confidence for fallback
    setAlternatives([]);
  };

  const performSimpleRecognition = (strokes: Stroke[]): string => {
    if (strokes.length === 0) return '';

    // Analyze stroke patterns for basic recognition
    const strokeCount = strokes.length;
    const totalPoints = strokes.reduce((sum, stroke) => sum + stroke.points.length, 0);
    const avgPointsPerStroke = totalPoints / strokeCount;

    // Simple heuristics
    if (strokeCount === 1 && avgPointsPerStroke < 10) {
      return recognizeSingleStroke(strokes[0]);
    } else if (strokeCount <= 3) {
      return recognizeSimpleCharacter(strokes);
    } else {
      return recognizeWord(strokes);
    }
  };

  const recognizeSingleStroke = (stroke: Stroke): string => {
    const points = stroke.points;
    if (points.length < 3) return '';

    const startPoint = points[0];
    const endPoint = points[points.length - 1];
    const midPoint = points[Math.floor(points.length / 2)];

    // Detect basic shapes and letters
    const width = Math.abs(endPoint.x - startPoint.x);
    const height = Math.abs(endPoint.y - startPoint.y);
    const isHorizontal = width > height * 2;
    const isVertical = height > width * 2;

    if (isHorizontal) return '-';
    if (isVertical) return '|';
    
    // Check for curves
    const isCircular = checkIfCircular(points);
    if (isCircular) return 'O';

    return '?';
  };

  const checkIfCircular = (points: Array<{ x: number; y: number }>): boolean => {
    if (points.length < 10) return false;

    const startPoint = points[0];
    const endPoint = points[points.length - 1];
    const distance = Math.sqrt(
      Math.pow(endPoint.x - startPoint.x, 2) + Math.pow(endPoint.y - startPoint.y, 2)
    );

    return distance < 20; // Close to starting point
  };

  const recognizeSimpleCharacter = (strokes: Stroke[]): string => {
    // Basic character recognition patterns
    const patterns = {
      'A': (strokes: Stroke[]) => strokes.length === 3,
      'H': (strokes: Stroke[]) => strokes.length === 3,
      'I': (strokes: Stroke[]) => strokes.length === 1,
      'L': (strokes: Stroke[]) => strokes.length === 2,
      'T': (strokes: Stroke[]) => strokes.length === 2,
    };

    for (const [char, pattern] of Object.entries(patterns)) {
      if (pattern(strokes)) {
        return char;
      }
    }

    return 'text';
  };

  const recognizeWord = (strokes: Stroke[]): string => {
    // For multiple strokes, return a generic word
    return 'handwritten text';
  };

  const handleAcceptText = () => {
    onTextRecognized(recognizedText, { strokes, shapes });
  };

  const handleAcceptAlternative = (alternative: string) => {
    onTextRecognized(alternative, { strokes, shapes });
  };

  const clearDrawing = () => {
    setStrokes([]);
    setShapes([]);
    setRecognizedText('');
    setConfidence(0);
    setAlternatives([]);
  };

  if (!visible) return null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Handwriting Recognition</Text>
        <TouchableOpacity onPress={onCancel} style={styles.closeButton}>
          <Ionicons name="close" size={24} color="#333" />
        </TouchableOpacity>
      </View>

      <Text style={styles.instruction}>
        Write or draw on the canvas below. Text will be recognized automatically.
      </Text>

      {/* Drawing Canvas */}
      <DrawingCanvas
        initialStrokes={strokes}
        initialShapes={shapes}
        onStrokesChange={handleStrokesChange}
        height={250}
        backgroundColor="#ffffff"
      />

      {/* Recognition Results */}
      <View style={styles.resultsContainer}>
        <View style={styles.resultsHeader}>
          <Text style={styles.resultsTitle}>Recognition Results</Text>
          {isProcessing && <ActivityIndicator size="small" color="#2e7d32" />}
        </View>

        {recognizedText ? (
          <View style={styles.recognitionResults}>
            {/* Primary Result */}
            <TouchableOpacity
              style={styles.primaryResult}
              onPress={handleAcceptText}
            >
              <Text style={styles.recognizedText}>{recognizedText}</Text>
              <View style={styles.resultMeta}>
                <Text style={styles.confidence}>
                  {Math.round(confidence * 100)}% confidence
                </Text>
                <Ionicons name="checkmark-circle" size={20} color="#2e7d32" />
              </View>
            </TouchableOpacity>

            {/* Alternative Results */}
            {alternatives.length > 0 && (
              <View style={styles.alternatives}>
                <Text style={styles.alternativesTitle}>Alternatives:</Text>
                {alternatives.map((alternative, index) => (
                  <TouchableOpacity
                    key={index}
                    style={styles.alternativeItem}
                    onPress={() => handleAcceptAlternative(alternative)}
                  >
                    <Text style={styles.alternativeText}>{alternative}</Text>
                    <Ionicons name="add-circle-outline" size={16} color="#666" />
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        ) : (
          <View style={styles.emptyResults}>
            <Ionicons name="create-outline" size={48} color="#ccc" />
            <Text style={styles.emptyText}>
              {isProcessing ? 'Recognizing handwriting...' : 'Start writing to see recognition results'}
            </Text>
          </View>
        )}
      </View>

      {/* Actions */}
      <View style={styles.actions}>
        <TouchableOpacity style={styles.clearButton} onPress={clearDrawing}>
          <Ionicons name="refresh-outline" size={20} color="#666" />
          <Text style={styles.clearButtonText}>Clear</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.recognizeButton} onPress={recognizeHandwriting}>
          <Ionicons name="scan-outline" size={20} color="#2e7d32" />
          <Text style={styles.recognizeButtonText}>Recognize Now</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.cancelButton} onPress={onCancel}>
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  closeButton: {
    padding: 4,
  },
  instruction: {
    fontSize: 14,
    color: '#666',
    marginBottom: 16,
    textAlign: 'center',
  },
  resultsContainer: {
    marginTop: 16,
    flex: 1,
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  resultsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  recognitionResults: {
    flex: 1,
  },
  primaryResult: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  recognizedText: {
    fontSize: 18,
    color: '#333',
    marginBottom: 8,
  },
  resultMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  confidence: {
    fontSize: 12,
    color: '#666',
  },
  alternatives: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  alternativesTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
  },
  alternativeItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 4,
  },
  alternativeText: {
    fontSize: 14,
    color: '#333',
  },
  emptyResults: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    marginTop: 16,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  clearButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f8f9fa',
  },
  clearButtonText: {
    marginLeft: 6,
    fontSize: 14,
    color: '#666',
  },
  recognizeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#e8f5e8',
  },
  recognizeButtonText: {
    marginLeft: 6,
    fontSize: 14,
    color: '#2e7d32',
    fontWeight: '600',
  },
  cancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  cancelButtonText: {
    fontSize: 14,
    color: '#666',
  },
});

export default HandwritingRecognition;