import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import TaskEditorScreen from '../../../src/screens/TaskEditorScreen';

export default function EditTaskPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  
  return <TaskEditorScreen taskId={id} />;
}