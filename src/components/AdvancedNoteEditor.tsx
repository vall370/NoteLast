import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle } from 'react-native-reanimated';
import DrawingCanvas from './DrawingCanvas';
import HandwritingRecognition from './HandwritingRecognition';
import PremiumGate from './PremiumGate';

interface NoteBlock {
  id: string;
  type: 'text' | 'heading' | 'list' | 'table' | 'code' | 'drawing' | 'handwriting' | 'image' | 'divider' | 'quote' | 'checklist';
  content: any;
  position: number;
  metadata?: any;
}

interface AdvancedNoteEditorProps {
  initialContent?: NoteBlock[];
  onContentChange: (blocks: NoteBlock[]) => void;
  readOnly?: boolean;
}

const AdvancedNoteEditor: React.FC<AdvancedNoteEditorProps> = ({
  initialContent = [],
  onContentChange,
  readOnly = false,
}) => {
  const [blocks, setBlocks] = useState<NoteBlock[]>(
    initialContent.length > 0 ? initialContent : [createEmptyTextBlock()]
  );
  const [selectedBlock, setSelectedBlock] = useState<string | null>(null);
  const [showBlockMenu, setShowBlockMenu] = useState(false);
  const [blockMenuPosition, setBlockMenuPosition] = useState({ x: 0, y: 0 });
  const [showHandwritingModal, setShowHandwritingModal] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);

  // Create default text block
  function createEmptyTextBlock(): NoteBlock {
    return {
      id: `block_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: 'text',
      content: { text: '' },
      position: 0,
    };
  }

  // Create different types of blocks
  const createBlock = useCallback((type: NoteBlock['type'], content: any = {}): NoteBlock => {
    const defaultContent = {
      text: { text: '' },
      heading: { text: '', level: 1 },
      list: { items: [''] },
      table: { rows: [['', '']], headers: ['Column 1', 'Column 2'] },
      code: { code: '', language: 'javascript' },
      quote: { text: '', author: '' },
      checklist: { items: [{ text: '', checked: false }] },
      divider: {},
      drawing: { strokes: [], shapes: [] },
      handwriting: { strokes: [], shapes: [], recognizedText: '' },
      image: { uri: '', caption: '' },
    };

    return {
      id: `block_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type,
      content: { ...defaultContent[type], ...content },
      position: blocks.length,
    };
  }, [blocks.length]);

  // Update block content
  const updateBlock = useCallback((blockId: string, newContent: any) => {
    setBlocks(prev => {
      const updated = prev.map(block =>
        block.id === blockId ? { ...block, content: { ...block.content, ...newContent } } : block
      );
      onContentChange(updated);
      return updated;
    });
  }, [onContentChange]);

  // Add new block
  const addBlock = useCallback((type: NoteBlock['type'], afterBlockId?: string) => {
    const newBlock = createBlock(type);
    
    setBlocks(prev => {
      let updated: NoteBlock[];
      if (afterBlockId) {
        const insertIndex = prev.findIndex(b => b.id === afterBlockId) + 1;
        updated = [
          ...prev.slice(0, insertIndex),
          newBlock,
          ...prev.slice(insertIndex).map(b => ({ ...b, position: b.position + 1 }))
        ];
      } else {
        updated = [...prev, newBlock];
      }
      
      onContentChange(updated);
      return updated;
    });

    setShowBlockMenu(false);
    setSelectedBlock(newBlock.id);
  }, [createBlock, onContentChange]);

  // Delete block
  const deleteBlock = useCallback((blockId: string) => {
    setBlocks(prev => {
      const filtered = prev.filter(b => b.id !== blockId);
      const updated = filtered.map((b, index) => ({ ...b, position: index }));
      onContentChange(updated);
      return updated;
    });
  }, [onContentChange]);

  // Move block up/down
  const moveBlock = useCallback((blockId: string, direction: 'up' | 'down') => {
    setBlocks(prev => {
      const currentIndex = prev.findIndex(b => b.id === blockId);
      if (
        (direction === 'up' && currentIndex === 0) ||
        (direction === 'down' && currentIndex === prev.length - 1)
      ) {
        return prev;
      }

      const newIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
      const updated = [...prev];
      [updated[currentIndex], updated[newIndex]] = [updated[newIndex], updated[currentIndex]];
      
      // Update positions
      updated.forEach((block, index) => {
        block.position = index;
      });

      onContentChange(updated);
      return updated;
    });
  }, [onContentChange]);

  // Handle block menu
  const showBlockMenuFor = useCallback((blockId: string, event: any) => {
    const { pageX, pageY } = event.nativeEvent;
    setBlockMenuPosition({ x: pageX, y: pageY });
    setSelectedBlock(blockId);
    setShowBlockMenu(true);
  }, []);

  // Handle handwriting recognition
  const handleHandwritingRecognition = (text: string, drawingData?: any) => {
    if (drawingData) {
      // Create a handwriting block with both drawing and recognized text
      addBlock('handwriting');
      if (selectedBlock) {
        updateBlock(selectedBlock, {
          strokes: drawingData.strokes,
          shapes: drawingData.shapes,
          recognizedText: text,
        });
      }
    } else {
      // Just add the text to current block or create new text block
      if (selectedBlock) {
        const currentBlock = blocks.find(b => b.id === selectedBlock);
        if (currentBlock?.type === 'text') {
          updateBlock(selectedBlock, { text: currentBlock.content.text + text });
        } else {
          addBlock('text');
        }
      } else {
        addBlock('text');
      }
    }
    setShowHandwritingModal(false);
  };

  // Block type menu options
  const blockTypeOptions = [
    { type: 'text' as const, icon: 'document-text-outline', label: 'Text' },
    { type: 'heading' as const, icon: 'text-outline', label: 'Heading' },
    { type: 'list' as const, icon: 'list-outline', label: 'List' },
    { type: 'checklist' as const, icon: 'checkbox-outline', label: 'Checklist' },
    { type: 'table' as const, icon: 'grid-outline', label: 'Table' },
    { type: 'code' as const, icon: 'code-slash-outline', label: 'Code' },
    { type: 'quote' as const, icon: 'chatbox-outline', label: 'Quote' },
    { type: 'divider' as const, icon: 'remove-outline', label: 'Divider' },
    { type: 'image' as const, icon: 'image-outline', label: 'Image' },
    { type: 'drawing' as const, icon: 'brush-outline', label: 'Drawing' },
    { type: 'handwriting' as const, icon: 'create-outline', label: 'Handwriting' },
  ];

  // Render different block types
  const renderBlock = useCallback((block: NoteBlock) => {
    const isSelected = selectedBlock === block.id;
    const blockStyle = [styles.block, isSelected && styles.selectedBlock];

    switch (block.type) {
      case 'text':
        return (
          <TextBlock
            key={block.id}
            block={block}
            style={blockStyle}
            onUpdate={(content) => updateBlock(block.id, content)}
            onLongPress={(event) => showBlockMenuFor(block.id, event)}
            readOnly={readOnly}
          />
        );

      case 'heading':
        return (
          <HeadingBlock
            key={block.id}
            block={block}
            style={blockStyle}
            onUpdate={(content) => updateBlock(block.id, content)}
            onLongPress={(event) => showBlockMenuFor(block.id, event)}
            readOnly={readOnly}
          />
        );

      case 'list':
        return (
          <ListBlock
            key={block.id}
            block={block}
            style={blockStyle}
            onUpdate={(content) => updateBlock(block.id, content)}
            onLongPress={(event) => showBlockMenuFor(block.id, event)}
            readOnly={readOnly}
          />
        );

      case 'checklist':
        return (
          <ChecklistBlock
            key={block.id}
            block={block}
            style={blockStyle}
            onUpdate={(content) => updateBlock(block.id, content)}
            onLongPress={(event) => showBlockMenuFor(block.id, event)}
            readOnly={readOnly}
          />
        );

      case 'table':
        return (
          <TableBlock
            key={block.id}
            block={block}
            style={blockStyle}
            onUpdate={(content) => updateBlock(block.id, content)}
            onLongPress={(event) => showBlockMenuFor(block.id, event)}
            readOnly={readOnly}
          />
        );

      case 'code':
        return (
          <CodeBlock
            key={block.id}
            block={block}
            style={blockStyle}
            onUpdate={(content) => updateBlock(block.id, content)}
            onLongPress={(event) => showBlockMenuFor(block.id, event)}
            readOnly={readOnly}
          />
        );

      case 'quote':
        return (
          <QuoteBlock
            key={block.id}
            block={block}
            style={blockStyle}
            onUpdate={(content) => updateBlock(block.id, content)}
            onLongPress={(event) => showBlockMenuFor(block.id, event)}
            readOnly={readOnly}
          />
        );

      case 'divider':
        return (
          <DividerBlock
            key={block.id}
            block={block}
            style={blockStyle}
            onLongPress={(event) => showBlockMenuFor(block.id, event)}
          />
        );

      default:
        return (
          <View key={block.id} style={blockStyle}>
            <Text>Unsupported block type: {block.type}</Text>
          </View>
        );
    }
  }, [selectedBlock, updateBlock, showBlockMenuFor, readOnly]);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {blocks.map(renderBlock)}
      </ScrollView>

      {/* Add Block Button */}
      {!readOnly && (
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => addBlock('text')}
        >
          <Ionicons name="add" size={24} color="#2e7d32" />
        </TouchableOpacity>
      )}

      {/* Block Menu Modal */}
      {showBlockMenu && (
        <BlockMenu
          visible={showBlockMenu}
          position={blockMenuPosition}
          selectedBlockId={selectedBlock}
          options={blockTypeOptions}
          onSelectType={(type) => addBlock(type, selectedBlock || undefined)}
          onMoveUp={() => selectedBlock && moveBlock(selectedBlock, 'up')}
          onMoveDown={() => selectedBlock && moveBlock(selectedBlock, 'down')}
          onDelete={() => selectedBlock && deleteBlock(selectedBlock)}
          onClose={() => setShowBlockMenu(false)}
        />
      )}
    </KeyboardAvoidingView>
  );
};

// Individual Block Components
const TextBlock: React.FC<{
  block: NoteBlock;
  style: any;
  onUpdate: (content: any) => void;
  onLongPress: (event: any) => void;
  readOnly: boolean;
}> = ({ block, style, onUpdate, onLongPress, readOnly }) => (
  <TouchableOpacity style={style} onLongPress={onLongPress} disabled={readOnly}>
    <TextInput
      style={styles.textInput}
      value={block.content.text}
      onChangeText={(text) => onUpdate({ text })}
      placeholder="Start typing..."
      multiline
      editable={!readOnly}
    />
  </TouchableOpacity>
);

const HeadingBlock: React.FC<{
  block: NoteBlock;
  style: any;
  onUpdate: (content: any) => void;
  onLongPress: (event: any) => void;
  readOnly: boolean;
}> = ({ block, style, onUpdate, onLongPress, readOnly }) => (
  <TouchableOpacity style={style} onLongPress={onLongPress} disabled={readOnly}>
    <TextInput
      style={[styles.textInput, styles[`heading${block.content.level}` as keyof typeof styles]]}
      value={block.content.text}
      onChangeText={(text) => onUpdate({ text })}
      placeholder="Heading..."
      editable={!readOnly}
    />
  </TouchableOpacity>
);

const ListBlock: React.FC<{
  block: NoteBlock;
  style: any;
  onUpdate: (content: any) => void;
  onLongPress: (event: any) => void;
  readOnly: boolean;
}> = ({ block, style, onUpdate, onLongPress, readOnly }) => (
  <TouchableOpacity style={style} onLongPress={onLongPress} disabled={readOnly}>
    {block.content.items.map((item: string, index: number) => (
      <View key={index} style={styles.listItem}>
        <Text style={styles.bullet}>•</Text>
        <TextInput
          style={styles.listItemInput}
          value={item}
          onChangeText={(text) => {
            const newItems = [...block.content.items];
            newItems[index] = text;
            onUpdate({ items: newItems });
          }}
          placeholder="List item..."
          editable={!readOnly}
        />
      </View>
    ))}
  </TouchableOpacity>
);

const ChecklistBlock: React.FC<{
  block: NoteBlock;
  style: any;
  onUpdate: (content: any) => void;
  onLongPress: (event: any) => void;
  readOnly: boolean;
}> = ({ block, style, onUpdate, onLongPress, readOnly }) => (
  <TouchableOpacity style={style} onLongPress={onLongPress} disabled={readOnly}>
    {block.content.items.map((item: { text: string; checked: boolean }, index: number) => (
      <View key={index} style={styles.checklistItem}>
        <TouchableOpacity
          onPress={() => {
            if (readOnly) return;
            const newItems = [...block.content.items];
            newItems[index].checked = !newItems[index].checked;
            onUpdate({ items: newItems });
          }}
        >
          <Ionicons
            name={item.checked ? 'checkbox' : 'checkbox-outline'}
            size={20}
            color={item.checked ? '#2e7d32' : '#666'}
          />
        </TouchableOpacity>
        <TextInput
          style={[styles.checklistItemInput, item.checked && styles.checkedText]}
          value={item.text}
          onChangeText={(text) => {
            const newItems = [...block.content.items];
            newItems[index].text = text;
            onUpdate({ items: newItems });
          }}
          placeholder="Checklist item..."
          editable={!readOnly}
        />
      </View>
    ))}
  </TouchableOpacity>
);

const TableBlock: React.FC<{
  block: NoteBlock;
  style: any;
  onUpdate: (content: any) => void;
  onLongPress: (event: any) => void;
  readOnly: boolean;
}> = ({ block, style, onUpdate, onLongPress, readOnly }) => (
  <TouchableOpacity style={style} onLongPress={onLongPress} disabled={readOnly}>
    <View style={styles.table}>
      {/* Headers */}
      <View style={styles.tableRow}>
        {block.content.headers.map((header: string, index: number) => (
          <TextInput
            key={index}
            style={[styles.tableCell, styles.tableHeader]}
            value={header}
            onChangeText={(text) => {
              const newHeaders = [...block.content.headers];
              newHeaders[index] = text;
              onUpdate({ headers: newHeaders });
            }}
            placeholder={`Header ${index + 1}`}
            editable={!readOnly}
          />
        ))}
      </View>
      
      {/* Rows */}
      {block.content.rows.map((row: string[], rowIndex: number) => (
        <View key={rowIndex} style={styles.tableRow}>
          {row.map((cell: string, cellIndex: number) => (
            <TextInput
              key={cellIndex}
              style={styles.tableCell}
              value={cell}
              onChangeText={(text) => {
                const newRows = [...block.content.rows];
                newRows[rowIndex][cellIndex] = text;
                onUpdate({ rows: newRows });
              }}
              placeholder="Cell"
              editable={!readOnly}
            />
          ))}
        </View>
      ))}
    </View>
  </TouchableOpacity>
);

const CodeBlock: React.FC<{
  block: NoteBlock;
  style: any;
  onUpdate: (content: any) => void;
  onLongPress: (event: any) => void;
  readOnly: boolean;
}> = ({ block, style, onUpdate, onLongPress, readOnly }) => (
  <TouchableOpacity style={style} onLongPress={onLongPress} disabled={readOnly}>
    <View style={styles.codeContainer}>
      <TextInput
        style={styles.languageInput}
        value={block.content.language}
        onChangeText={(language) => onUpdate({ language })}
        placeholder="Language"
        editable={!readOnly}
      />
      <TextInput
        style={styles.codeInput}
        value={block.content.code}
        onChangeText={(code) => onUpdate({ code })}
        placeholder="Enter code..."
        multiline
        fontFamily="monospace"
        editable={!readOnly}
      />
    </View>
  </TouchableOpacity>
);

const QuoteBlock: React.FC<{
  block: NoteBlock;
  style: any;
  onUpdate: (content: any) => void;
  onLongPress: (event: any) => void;
  readOnly: boolean;
}> = ({ block, style, onUpdate, onLongPress, readOnly }) => (
  <TouchableOpacity style={style} onLongPress={onLongPress} disabled={readOnly}>
    <View style={styles.quoteContainer}>
      <View style={styles.quoteLine} />
      <View style={styles.quoteContent}>
        <TextInput
          style={styles.quoteText}
          value={block.content.text}
          onChangeText={(text) => onUpdate({ text })}
          placeholder="Quote..."
          multiline
          editable={!readOnly}
        />
        <TextInput
          style={styles.quoteAuthor}
          value={block.content.author}
          onChangeText={(author) => onUpdate({ author })}
          placeholder="Author"
          editable={!readOnly}
        />
      </View>
    </View>
  </TouchableOpacity>
);

const DividerBlock: React.FC<{
  block: NoteBlock;
  style: any;
  onLongPress: (event: any) => void;
}> = ({ block, style, onLongPress }) => (
  <TouchableOpacity style={style} onLongPress={onLongPress}>
    <View style={styles.divider} />
  </TouchableOpacity>
);

// Block Menu Component
const BlockMenu: React.FC<{
  visible: boolean;
  position: { x: number; y: number };
  selectedBlockId: string | null;
  options: Array<{ type: NoteBlock['type']; icon: string; label: string }>;
  onSelectType: (type: NoteBlock['type']) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
  onClose: () => void;
}> = ({ visible, position, options, onSelectType, onMoveUp, onMoveDown, onDelete, onClose }) => {
  if (!visible) return null;

  return (
    <View style={[styles.blockMenu, { top: position.y, left: position.x }]}>
      <Text style={styles.blockMenuTitle}>Insert Block</Text>
      {options.map((option) => (
        <TouchableOpacity
          key={option.type}
          style={styles.blockMenuOption}
          onPress={() => onSelectType(option.type)}
        >
          <Ionicons name={option.icon as any} size={20} color="#333" />
          <Text style={styles.blockMenuOptionText}>{option.label}</Text>
        </TouchableOpacity>
      ))}
      
      <View style={styles.blockMenuSeparator} />
      
      <TouchableOpacity style={styles.blockMenuOption} onPress={onMoveUp}>
        <Ionicons name="arrow-up" size={20} color="#333" />
        <Text style={styles.blockMenuOptionText}>Move Up</Text>
      </TouchableOpacity>
      
      <TouchableOpacity style={styles.blockMenuOption} onPress={onMoveDown}>
        <Ionicons name="arrow-down" size={20} color="#333" />
        <Text style={styles.blockMenuOptionText}>Move Down</Text>
      </TouchableOpacity>
      
      <TouchableOpacity style={styles.blockMenuOption} onPress={onDelete}>
        <Ionicons name="trash" size={20} color="#e53e3e" />
        <Text style={[styles.blockMenuOptionText, { color: '#e53e3e' }]}>Delete</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 80,
  },
  block: {
    marginBottom: 8,
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  selectedBlock: {
    backgroundColor: '#f0f8ff',
    borderWidth: 1,
    borderColor: '#2e7d32',
  },
  textInput: {
    fontSize: 16,
    color: '#333',
    padding: 12,
    minHeight: 44,
  },
  heading1: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  heading2: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  heading3: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingLeft: 12,
  },
  bullet: {
    fontSize: 16,
    color: '#333',
    marginRight: 8,
    marginTop: 12,
  },
  listItemInput: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    padding: 12,
    minHeight: 44,
  },
  checklistItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
  },
  checklistItemInput: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    padding: 12,
    minHeight: 44,
    marginLeft: 8,
  },
  checkedText: {
    textDecorationLine: 'line-through',
    color: '#999',
  },
  table: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
  },
  tableCell: {
    flex: 1,
    padding: 8,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#e0e0e0',
    fontSize: 14,
  },
  tableHeader: {
    backgroundColor: '#f8f9fa',
    fontWeight: 'bold',
  },
  codeContainer: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  languageInput: {
    padding: 8,
    borderBottomWidth: 1,
    borderColor: '#e0e0e0',
    fontSize: 12,
    color: '#666',
  },
  codeInput: {
    padding: 12,
    fontSize: 14,
    fontFamily: Platform.select({ ios: 'Courier', android: 'monospace' }),
    color: '#333',
    minHeight: 100,
  },
  quoteContainer: {
    flexDirection: 'row',
    padding: 12,
  },
  quoteLine: {
    width: 4,
    backgroundColor: '#2e7d32',
    borderRadius: 2,
    marginRight: 12,
  },
  quoteContent: {
    flex: 1,
  },
  quoteText: {
    fontSize: 16,
    fontStyle: 'italic',
    color: '#333',
    marginBottom: 8,
  },
  quoteAuthor: {
    fontSize: 14,
    color: '#666',
  },
  divider: {
    height: 1,
    backgroundColor: '#e0e0e0',
    marginVertical: 16,
  },
  addButton: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#e8f5e8',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  blockMenu: {
    position: 'absolute',
    backgroundColor: '#fff',
    borderRadius: 8,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    padding: 8,
    minWidth: 180,
    maxWidth: 220,
    zIndex: 1000,
  },
  blockMenuTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#666',
    textTransform: 'uppercase',
    marginBottom: 8,
    paddingHorizontal: 8,
  },
  blockMenuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 4,
  },
  blockMenuOptionText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#333',
  },
  blockMenuSeparator: {
    height: 1,
    backgroundColor: '#e0e0e0',
    marginVertical: 4,
  },
});

export default AdvancedNoteEditor;