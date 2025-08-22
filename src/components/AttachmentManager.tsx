import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  Alert,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { NoteAttachment } from '../types';

interface AttachmentManagerProps {
  attachments: NoteAttachment[];
  onAttachmentsChange: (attachments: NoteAttachment[]) => void;
}

const AttachmentManager: React.FC<AttachmentManagerProps> = ({
  attachments,
  onAttachmentsChange,
}) => {
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const requestPermissions = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission denied', 'We need gallery permissions to add images');
      return false;
    }
    return true;
  };

  const pickImage = async () => {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const newAttachment: NoteAttachment = {
        id: `attachment_${Date.now()}`,
        type: 'image',
        uri: asset.uri,
        name: asset.fileName || `image_${Date.now()}.jpg`,
        size: asset.fileSize || 0,
        mimeType: asset.type || 'image/jpeg',
        createdAt: new Date(),
      };
      
      onAttachmentsChange([...attachments, newAttachment]);
      setShowAddMenu(false);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission denied', 'We need camera permissions to take photos');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const newAttachment: NoteAttachment = {
        id: `attachment_${Date.now()}`,
        type: 'image',
        uri: asset.uri,
        name: asset.fileName || `photo_${Date.now()}.jpg`,
        size: asset.fileSize || 0,
        mimeType: asset.type || 'image/jpeg',
        createdAt: new Date(),
      };
      
      onAttachmentsChange([...attachments, newAttachment]);
      setShowAddMenu(false);
    }
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        const newAttachment: NoteAttachment = {
          id: `attachment_${Date.now()}`,
          type: 'file',
          uri: asset.uri,
          name: asset.name,
          size: asset.size || 0,
          mimeType: asset.mimeType || 'application/octet-stream',
          createdAt: new Date(),
        };
        
        onAttachmentsChange([...attachments, newAttachment]);
        setShowAddMenu(false);
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to pick document');
    }
  };

  const removeAttachment = (attachmentId: string) => {
    Alert.alert(
      'Remove Attachment',
      'Are you sure you want to remove this attachment?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            const updated = attachments.filter(a => a.id !== attachmentId);
            onAttachmentsChange(updated);
          },
        },
      ]
    );
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const renderAttachment = (attachment: NoteAttachment) => {
    if (attachment.type === 'image') {
      return (
        <View key={attachment.id} style={styles.attachmentItem}>
          <TouchableOpacity
            onPress={() => setSelectedImage(attachment.uri)}
            style={styles.imageContainer}
          >
            <Image source={{ uri: attachment.uri }} style={styles.attachmentImage} />
          </TouchableOpacity>
          <View style={styles.attachmentInfo}>
            <Text style={styles.attachmentName} numberOfLines={1}>
              {attachment.name}
            </Text>
            <Text style={styles.attachmentSize}>
              {formatFileSize(attachment.size)}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => removeAttachment(attachment.id)}
            style={styles.removeButton}
          >
            <Ionicons name="close-circle" size={20} color="#e91e63" />
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View key={attachment.id} style={styles.attachmentItem}>
        <View style={styles.fileIcon}>
          <Ionicons name="document" size={24} color="#666" />
        </View>
        <View style={styles.attachmentInfo}>
          <Text style={styles.attachmentName} numberOfLines={1}>
            {attachment.name}
          </Text>
          <Text style={styles.attachmentSize}>
            {formatFileSize(attachment.size)}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => removeAttachment(attachment.id)}
          style={styles.removeButton}
        >
          <Ionicons name="close-circle" size={20} color="#e91e63" />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {attachments.length > 0 && (
        <View style={styles.attachmentsSection}>
          <Text style={styles.sectionTitle}>Attachments</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {attachments.map(renderAttachment)}
          </ScrollView>
        </View>
      )}

      <TouchableOpacity
        style={styles.addButton}
        onPress={() => setShowAddMenu(true)}
      >
        <Ionicons name="attach" size={20} color="#2e7d32" />
        <Text style={styles.addButtonText}>Add Attachment</Text>
      </TouchableOpacity>

      <Modal
        visible={showAddMenu}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAddMenu(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          onPress={() => setShowAddMenu(false)}
        >
          <View style={styles.addMenu}>
            <TouchableOpacity style={styles.menuItem} onPress={takePhoto}>
              <Ionicons name="camera" size={24} color="#333" />
              <Text style={styles.menuItemText}>Take Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.menuItem} onPress={pickImage}>
              <Ionicons name="images" size={24} color="#333" />
              <Text style={styles.menuItemText}>Choose from Gallery</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.menuItem} onPress={pickDocument}>
              <Ionicons name="document" size={24} color="#333" />
              <Text style={styles.menuItemText}>Add Document</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={!!selectedImage}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedImage(null)}
      >
        <TouchableOpacity
          style={styles.imageModalOverlay}
          onPress={() => setSelectedImage(null)}
        >
          <Image source={{ uri: selectedImage || '' }} style={styles.fullScreenImage} />
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  attachmentsSection: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  attachmentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    padding: 8,
    borderRadius: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    width: 200,
  },
  imageContainer: {
    marginRight: 8,
  },
  attachmentImage: {
    width: 40,
    height: 40,
    borderRadius: 4,
  },
  fileIcon: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    marginRight: 8,
  },
  attachmentInfo: {
    flex: 1,
  },
  attachmentName: {
    fontSize: 12,
    fontWeight: '500',
    color: '#333',
  },
  attachmentSize: {
    fontSize: 10,
    color: '#666',
    marginTop: 2,
  },
  removeButton: {
    padding: 4,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    borderStyle: 'dashed',
  },
  addButtonText: {
    marginLeft: 8,
    color: '#2e7d32',
    fontSize: 14,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  addMenu: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  menuItemText: {
    marginLeft: 16,
    fontSize: 16,
    color: '#333',
  },
  imageModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullScreenImage: {
    width: '90%',
    height: '70%',
    resizeMode: 'contain',
  },
});

export default AttachmentManager;