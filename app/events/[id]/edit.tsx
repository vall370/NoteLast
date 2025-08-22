import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import EventEditorScreen from '../../../src/screens/EventEditorScreen';

export default function EditEventPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  
  return <EventEditorScreen eventId={id} />;
}