import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  PanResponder,
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path, G, Rect, Circle, Line } from 'react-native-svg';
import * as FileSystem from 'expo-file-system';
import { captureRef } from 'react-native-view-shot';

interface Point {
  x: number;
  y: number;
  pressure?: number;
  timestamp: number;
}

interface Stroke {
  id: string;
  points: Point[];
  color: string;
  width: number;
  tool: DrawingTool;
  opacity: number;
}

interface Shape {
  id: string;
  type: 'rectangle' | 'circle' | 'line' | 'arrow';
  startPoint: Point;
  endPoint: Point;
  color: string;
  width: number;
  opacity: number;
}

type DrawingTool = 'pen' | 'pencil' | 'highlighter' | 'eraser' | 'shape' | 'text';

interface DrawingCanvasProps {
  initialStrokes?: Stroke[];
  initialShapes?: Shape[];
  onStrokesChange: (strokes: Stroke[], shapes: Shape[]) => void;
  width?: number;
  height?: number;
  readOnly?: boolean;
  backgroundColor?: string;
}

const TOOL_COLORS = {
  pen: '#000000',
  pencil: '#666666',
  highlighter: '#ffff00',
  eraser: '#ffffff',
  shape: '#2e7d32',
  text: '#000000',
};

const TOOL_WIDTHS = {
  pen: 2,
  pencil: 1,
  highlighter: 8,
  eraser: 10,
  shape: 2,
  text: 1,
};

const DrawingCanvas: React.FC<DrawingCanvasProps> = ({
  initialStrokes = [],
  initialShapes = [],
  onStrokesChange,
  width,
  height,
  readOnly = false,
  backgroundColor = '#ffffff',
}) => {
  const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
  const canvasWidth = width || screenWidth - 32;
  const canvasHeight = height || 400;

  const [strokes, setStrokes] = useState<Stroke[]>(initialStrokes);
  const [shapes, setShapes] = useState<Shape[]>(initialShapes);
  const [currentStroke, setCurrentStroke] = useState<Stroke | null>(null);
  const [currentShape, setCurrentShape] = useState<Shape | null>(null);
  const [currentTool, setCurrentTool] = useState<DrawingTool>('pen');
  const [currentColor, setCurrentColor] = useState(TOOL_COLORS.pen);
  const [currentWidth, setCurrentWidth] = useState(TOOL_WIDTHS.pen);
  const [isDrawing, setIsDrawing] = useState(false);
  const [showTools, setShowTools] = useState(true);
  const [shapeMode, setShapeMode] = useState<'rectangle' | 'circle' | 'line' | 'arrow'>('rectangle');

  const canvasRef = useRef<View>(null);
  const pathRef = useRef('');

  useEffect(() => {
    onStrokesChange(strokes, shapes);
  }, [strokes, shapes, onStrokesChange]);

  const createPath = useCallback((points: Point[]) => {
    if (points.length < 2) return '';

    let path = `M ${points[0].x} ${points[0].y}`;
    
    for (let i = 1; i < points.length; i++) {
      const prevPoint = points[i - 1];
      const currentPoint = points[i];
      
      // Use quadratic curves for smooth lines
      const cpx = (prevPoint.x + currentPoint.x) / 2;
      const cpy = (prevPoint.y + currentPoint.y) / 2;
      
      if (i === 1) {
        path += ` Q ${prevPoint.x} ${prevPoint.y} ${cpx} ${cpy}`;
      } else {
        path += ` Q ${cpx} ${cpy} ${currentPoint.x} ${currentPoint.y}`;
      }
    }
    
    return path;
  }, []);

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => !readOnly,
    onMoveShouldSetPanResponder: () => !readOnly,

    onPanResponderGrant: (evt) => {
      if (readOnly) return;

      const { locationX, locationY } = evt.nativeEvent;
      const point: Point = {
        x: locationX,
        y: locationY,
        pressure: evt.nativeEvent.force || 1,
        timestamp: Date.now(),
      };

      setIsDrawing(true);

      if (currentTool === 'shape') {
        const newShape: Shape = {
          id: `shape_${Date.now()}`,
          type: shapeMode,
          startPoint: point,
          endPoint: point,
          color: currentColor,
          width: currentWidth,
          opacity: 1,
        };
        setCurrentShape(newShape);
      } else {
        const newStroke: Stroke = {
          id: `stroke_${Date.now()}`,
          points: [point],
          color: currentColor,
          width: currentWidth,
          tool: currentTool,
          opacity: currentTool === 'highlighter' ? 0.4 : 1,
        };
        setCurrentStroke(newStroke);
        pathRef.current = `M ${point.x} ${point.y}`;
      }
    },

    onPanResponderMove: (evt) => {
      if (readOnly || !isDrawing) return;

      const { locationX, locationY } = evt.nativeEvent;
      const point: Point = {
        x: locationX,
        y: locationY,
        pressure: evt.nativeEvent.force || 1,
        timestamp: Date.now(),
      };

      if (currentTool === 'shape' && currentShape) {
        setCurrentShape({
          ...currentShape,
          endPoint: point,
        });
      } else if (currentStroke) {
        const updatedStroke = {
          ...currentStroke,
          points: [...currentStroke.points, point],
        };
        setCurrentStroke(updatedStroke);
        pathRef.current = createPath(updatedStroke.points);
      }
    },

    onPanResponderRelease: () => {
      if (readOnly || !isDrawing) return;

      setIsDrawing(false);

      if (currentTool === 'shape' && currentShape) {
        setShapes(prev => [...prev, currentShape]);
        setCurrentShape(null);
      } else if (currentStroke) {
        if (currentTool === 'eraser') {
          // Implement erasing logic
          handleErasing(currentStroke);
        } else {
          setStrokes(prev => [...prev, currentStroke]);
        }
        setCurrentStroke(null);
      }
    },
  });

  const handleErasing = (eraserStroke: Stroke) => {
    const eraserPath = eraserStroke.points;
    
    setStrokes(prev => 
      prev.filter(stroke => {
        // Check if any point in the stroke intersects with eraser path
        return !stroke.points.some(point => 
          eraserPath.some(eraserPoint => 
            Math.abs(point.x - eraserPoint.x) < eraserStroke.width &&
            Math.abs(point.y - eraserPoint.y) < eraserStroke.width
          )
        );
      })
    );

    setShapes(prev =>
      prev.filter(shape => {
        // Check if shape intersects with eraser
        return !eraserPath.some(eraserPoint => {
          const { startPoint, endPoint } = shape;
          return (
            eraserPoint.x >= Math.min(startPoint.x, endPoint.x) - eraserStroke.width &&
            eraserPoint.x <= Math.max(startPoint.x, endPoint.x) + eraserStroke.width &&
            eraserPoint.y >= Math.min(startPoint.y, endPoint.y) - eraserStroke.width &&
            eraserPoint.y <= Math.max(startPoint.y, endPoint.y) + eraserStroke.width
          );
        });
      })
    );
  };

  const changeTool = (tool: DrawingTool) => {
    setCurrentTool(tool);
    setCurrentColor(TOOL_COLORS[tool]);
    setCurrentWidth(TOOL_WIDTHS[tool]);
  };

  const changeColor = (color: string) => {
    setCurrentColor(color);
  };

  const changeWidth = (width: number) => {
    setCurrentWidth(width);
  };

  const clearCanvas = () => {
    Alert.alert(
      'Clear Canvas',
      'Are you sure you want to clear all drawings?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => {
            setStrokes([]);
            setShapes([]);
            setCurrentStroke(null);
            setCurrentShape(null);
          },
        },
      ]
    );
  };

  const undoLastStroke = () => {
    if (shapes.length > 0) {
      setShapes(prev => prev.slice(0, -1));
    } else if (strokes.length > 0) {
      setStrokes(prev => prev.slice(0, -1));
    }
  };

  const exportDrawing = async () => {
    try {
      if (!canvasRef.current) return;

      const uri = await captureRef(canvasRef.current, {
        format: 'png',
        quality: 1.0,
      });

      Alert.alert('Export Success', `Drawing saved to: ${uri}`);
      return uri;
    } catch (error) {
      console.error('Export error:', error);
      Alert.alert('Export Error', 'Failed to export drawing');
    }
  };

  const renderShape = (shape: Shape) => {
    const { startPoint, endPoint, color, width, opacity, type } = shape;
    const props = {
      stroke: color,
      strokeWidth: width,
      fill: 'none',
      opacity,
    };

    switch (type) {
      case 'rectangle':
        return (
          <Rect
            key={shape.id}
            x={Math.min(startPoint.x, endPoint.x)}
            y={Math.min(startPoint.y, endPoint.y)}
            width={Math.abs(endPoint.x - startPoint.x)}
            height={Math.abs(endPoint.y - startPoint.y)}
            {...props}
          />
        );
      case 'circle':
        const centerX = (startPoint.x + endPoint.x) / 2;
        const centerY = (startPoint.y + endPoint.y) / 2;
        const radius = Math.sqrt(
          Math.pow(endPoint.x - startPoint.x, 2) + Math.pow(endPoint.y - startPoint.y, 2)
        ) / 2;
        return (
          <Circle
            key={shape.id}
            cx={centerX}
            cy={centerY}
            r={radius}
            {...props}
          />
        );
      case 'line':
      case 'arrow':
        return (
          <Line
            key={shape.id}
            x1={startPoint.x}
            y1={startPoint.y}
            x2={endPoint.x}
            y2={endPoint.y}
            {...props}
          />
        );
      default:
        return null;
    }
  };

  const COLORS = ['#000000', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff', '#ffa500'];
  const WIDTHS = [1, 2, 4, 6, 8, 12];

  return (
    <View style={styles.container}>
      {/* Toolbar */}
      {showTools && !readOnly && (
        <View style={styles.toolbar}>
          {/* Drawing Tools */}
          <View style={styles.toolSection}>
            {(['pen', 'pencil', 'highlighter', 'eraser', 'shape'] as DrawingTool[]).map(tool => (
              <TouchableOpacity
                key={tool}
                style={[styles.toolButton, currentTool === tool && styles.activeTool]}
                onPress={() => changeTool(tool)}
              >
                <Ionicons
                  name={
                    tool === 'pen' ? 'create-outline' :
                    tool === 'pencil' ? 'pencil-outline' :
                    tool === 'highlighter' ? 'color-fill-outline' :
                    tool === 'eraser' ? 'remove-outline' :
                    'shapes-outline'
                  }
                  size={20}
                  color={currentTool === tool ? '#2e7d32' : '#666'}
                />
              </TouchableOpacity>
            ))}
          </View>

          {/* Shape Mode Selection */}
          {currentTool === 'shape' && (
            <View style={styles.toolSection}>
              {(['rectangle', 'circle', 'line', 'arrow'] as const).map(shape => (
                <TouchableOpacity
                  key={shape}
                  style={[styles.toolButton, shapeMode === shape && styles.activeTool]}
                  onPress={() => setShapeMode(shape)}
                >
                  <Ionicons
                    name={
                      shape === 'rectangle' ? 'square-outline' :
                      shape === 'circle' ? 'ellipse-outline' :
                      shape === 'line' ? 'remove-outline' :
                      'arrow-forward-outline'
                    }
                    size={16}
                    color={shapeMode === shape ? '#2e7d32' : '#666'}
                  />
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Colors */}
          <View style={styles.toolSection}>
            {COLORS.map(color => (
              <TouchableOpacity
                key={color}
                style={[
                  styles.colorButton,
                  { backgroundColor: color },
                  currentColor === color && styles.activeColor
                ]}
                onPress={() => changeColor(color)}
              />
            ))}
          </View>

          {/* Width */}
          <View style={styles.toolSection}>
            {WIDTHS.map(width => (
              <TouchableOpacity
                key={width}
                style={[styles.widthButton, currentWidth === width && styles.activeWidth]}
                onPress={() => changeWidth(width)}
              >
                <View style={[styles.widthIndicator, { width, height: width }]} />
              </TouchableOpacity>
            ))}
          </View>

          {/* Actions */}
          <View style={styles.toolSection}>
            <TouchableOpacity style={styles.actionButton} onPress={undoLastStroke}>
              <Ionicons name="arrow-undo-outline" size={20} color="#666" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={clearCanvas}>
              <Ionicons name="trash-outline" size={20} color="#e53e3e" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={exportDrawing}>
              <Ionicons name="download-outline" size={20} color="#666" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Canvas */}
      <View
        ref={canvasRef}
        style={[
          styles.canvas,
          { width: canvasWidth, height: canvasHeight, backgroundColor }
        ]}
        {...panResponder.panHandlers}
      >
        <Svg width={canvasWidth} height={canvasHeight}>
          {/* Render completed strokes */}
          {strokes.map(stroke => (
            <Path
              key={stroke.id}
              d={createPath(stroke.points)}
              stroke={stroke.color}
              strokeWidth={stroke.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              opacity={stroke.opacity}
            />
          ))}

          {/* Render completed shapes */}
          {shapes.map(renderShape)}

          {/* Render current stroke */}
          {currentStroke && (
            <Path
              d={createPath(currentStroke.points)}
              stroke={currentStroke.color}
              strokeWidth={currentStroke.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              opacity={currentStroke.opacity}
            />
          )}

          {/* Render current shape */}
          {currentShape && renderShape(currentShape)}
        </Svg>
      </View>

      {/* Toggle Toolbar */}
      {!readOnly && (
        <TouchableOpacity
          style={styles.toggleToolbar}
          onPress={() => setShowTools(!showTools)}
        >
          <Ionicons
            name={showTools ? 'chevron-up' : 'chevron-down'}
            size={20}
            color="#666"
          />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    padding: 8,
    marginBottom: 8,
    alignItems: 'center',
  },
  toolSection: {
    flexDirection: 'row',
    marginRight: 16,
    alignItems: 'center',
  },
  toolButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 2,
  },
  activeTool: {
    backgroundColor: '#e8f5e8',
  },
  colorButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginHorizontal: 2,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  activeColor: {
    borderWidth: 2,
    borderColor: '#2e7d32',
  },
  widthButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 2,
  },
  activeWidth: {
    backgroundColor: '#e8f5e8',
  },
  widthIndicator: {
    backgroundColor: '#333',
    borderRadius: 10,
  },
  actionButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 2,
  },
  canvas: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
  },
  toggleToolbar: {
    marginTop: 8,
    padding: 8,
  },
});

export default DrawingCanvas;