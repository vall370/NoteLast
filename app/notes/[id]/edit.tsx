import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import NoteEditorScreen from '../../../src/screens/NoteEditorScreen';

export default function EditNotePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  
  return <NoteEditorScreen noteId={id} />;
}