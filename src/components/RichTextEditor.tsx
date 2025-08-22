import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface RichTextEditorProps {
  content: string;
  onContentChange: (content: string) => void;
  placeholder?: string;
}

interface TextStyle {
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

const RichTextEditor: React.FC<RichTextEditorProps> = ({
  content,
  onContentChange,
  placeholder = 'Start writing...',
}) => {
  const [currentStyle, setCurrentStyle] = useState<TextStyle>({
    bold: false,
    italic: false,
    underline: false,
  });
  const [showToolbar, setShowToolbar] = useState(false);
  const textInputRef = useRef<TextInput>(null);
  const [selectionStart, setSelectionStart] = useState(0);
  const [selectionEnd, setSelectionEnd] = useState(0);

  const toggleStyle = (styleType: keyof TextStyle) => {
    setCurrentStyle(prev => ({
      ...prev,
      [styleType]: !prev[styleType],
    }));
  };

  const applyFormatting = (format: string) => {
    if (selectionStart === selectionEnd) {
      Alert.alert('Select Text', 'Please select some text to format.');
      return;
    }

    const beforeText = content.substring(0, selectionStart);
    const selectedText = content.substring(selectionStart, selectionEnd);
    const afterText = content.substring(selectionEnd);

    let formattedText = selectedText;
    
    switch (format) {
      case 'bold':
        formattedText = `**${selectedText}**`;
        break;
      case 'italic':
        formattedText = `*${selectedText}*`;
        break;
      case 'underline':
        formattedText = `<u>${selectedText}</u>`;
        break;
    }

    const newContent = beforeText + formattedText + afterText;
    onContentChange(newContent);
  };

  const insertList = (type: 'bullet' | 'numbered') => {
    const lines = content.split('\n');
    const currentLineIndex = content.substring(0, selectionStart).split('\n').length - 1;
    const currentLine = lines[currentLineIndex];

    const listPrefix = type === 'bullet' ? '• ' : '1. ';
    
    if (currentLine.trim() === '') {
      lines[currentLineIndex] = listPrefix;
    } else {
      lines.splice(currentLineIndex + 1, 0, listPrefix);
    }

    const newContent = lines.join('\n');
    onContentChange(newContent);
  };

  const insertHeading = (level: number) => {
    const headingPrefix = '#'.repeat(level) + ' ';
    const lines = content.split('\n');
    const currentLineIndex = content.substring(0, selectionStart).split('\n').length - 1;
    
    if (lines[currentLineIndex].trim() === '') {
      lines[currentLineIndex] = headingPrefix;
    } else {
      lines.splice(currentLineIndex + 1, 0, headingPrefix);
    }

    const newContent = lines.join('\n');
    onContentChange(newContent);
  };

  const handleSelectionChange = (event: any) => {
    const { start, end } = event.nativeEvent.selection;
    setSelectionStart(start);
    setSelectionEnd(end);
  };

  return (
    <View style={styles.container}>
      {/* Formatting Toolbar */}
      <ScrollView
        horizontal
        style={styles.toolbar}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.toolbarContent}
      >
        <TouchableOpacity
          style={[styles.toolbarButton, currentStyle.bold && styles.activeButton]}
          onPress={() => applyFormatting('bold')}
        >
          <Text style={[styles.toolbarButtonText, currentStyle.bold && styles.activeButtonText]}>
            B
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.toolbarButton, currentStyle.italic && styles.activeButton]}
          onPress={() => applyFormatting('italic')}
        >
          <Text style={[styles.toolbarButtonText, styles.italicText, currentStyle.italic && styles.activeButtonText]}>
            I
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.toolbarButton, currentStyle.underline && styles.activeButton]}
          onPress={() => applyFormatting('underline')}
        >
          <Text style={[styles.toolbarButtonText, styles.underlineText, currentStyle.underline && styles.activeButtonText]}>
            U
          </Text>
        </TouchableOpacity>

        <View style={styles.separator} />

        <TouchableOpacity
          style={styles.toolbarButton}
          onPress={() => insertHeading(1)}
        >
          <Text style={styles.toolbarButtonText}>H1</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolbarButton}
          onPress={() => insertHeading(2)}
        >
          <Text style={styles.toolbarButtonText}>H2</Text>
        </TouchableOpacity>

        <View style={styles.separator} />

        <TouchableOpacity
          style={styles.toolbarIconButton}
          onPress={() => insertList('bullet')}
        >
          <Ionicons name="list" size={18} color="#333" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolbarIconButton}
          onPress={() => insertList('numbered')}
        >
          <Ionicons name="list-outline" size={18} color="#333" />
        </TouchableOpacity>

        <View style={styles.separator} />

        <TouchableOpacity
          style={styles.toolbarIconButton}
          onPress={() => {
            const newContent = content + '\n---\n';
            onContentChange(newContent);
          }}
        >
          <Ionicons name="remove" size={18} color="#333" />
        </TouchableOpacity>
      </ScrollView>

      {/* Text Input */}
      <TextInput
        ref={textInputRef}
        style={styles.textInput}
        value={content}
        onChangeText={onContentChange}
        onSelectionChange={handleSelectionChange}
        placeholder={placeholder}
        multiline
        textAlignVertical="top"
        onFocus={() => setShowToolbar(true)}
        onBlur={() => setShowToolbar(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  toolbar: {
    maxHeight: 50,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    backgroundColor: '#f8f9fa',
  },
  toolbarContent: {
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  toolbarButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: 2,
    borderRadius: 4,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    minWidth: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeButton: {
    backgroundColor: '#2e7d32',
    borderColor: '#2e7d32',
  },
  toolbarButtonText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
  },
  activeButtonText: {
    color: '#fff',
  },
  italicText: {
    fontStyle: 'italic',
  },
  underlineText: {
    textDecorationLine: 'underline',
  },
  toolbarIconButton: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginHorizontal: 2,
    borderRadius: 4,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  separator: {
    width: 1,
    height: 30,
    backgroundColor: '#e0e0e0',
    marginHorizontal: 8,
  },
  textInput: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    lineHeight: 24,
    padding: 16,
    textAlignVertical: 'top',
  },
});

export default RichTextEditor;