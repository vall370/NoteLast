export interface NoteAttachment {
  id: string;
  type: 'image' | 'audio' | 'file';
  uri: string;
  name: string;
  size: number;
  mimeType: string;
  createdAt: Date;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  notebookId: string;
  tags: string[];
  attachments: NoteAttachment[];
  createdAt: Date;
  updatedAt: Date;
  isFavorite: boolean;
  isPinned: boolean;
  isDeleted: boolean;
  deletedAt?: Date;
  reminderDate?: Date;
}

export interface Notebook {
  id: string;
  name: string;
  color: string;
  createdAt: Date;
  updatedAt: Date;
  noteCount: number;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  noteCount: number;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  completed: boolean;
  priority: 'low' | 'medium' | 'high';
  dueDate?: Date;
  completedAt?: Date;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
  deletedAt?: Date;
}

export interface Event {
  id: string;
  title: string;
  description?: string;
  startDate: Date;
  endDate?: Date;
  location?: string;
  isAllDay: boolean;
  reminders: number[]; // minutes before event
  tags: string[];
  color: string;
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
  deletedAt?: Date;
}

export interface FileItem {
  id: string;
  name: string;
  originalName: string;
  mimeType: string;
  size: number;
  uri: string;
  thumbnail?: string;
  tags: string[];
  description?: string;
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
  deletedAt?: Date;
}

export interface FormField {
  id: string;
  type: 'text' | 'textarea' | 'select' | 'checkbox' | 'radio' | 'date' | 'number' | 'email';
  label: string;
  required: boolean;
  options?: string[]; // for select, radio
  placeholder?: string;
  defaultValue?: any;
}

export interface Form {
  id: string;
  title: string;
  description?: string;
  fields: FormField[];
  responses: FormResponse[];
  isPublic: boolean;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
  deletedAt?: Date;
}

export interface FormResponse {
  id: string;
  formId: string;
  responses: Record<string, any>;
  submittedAt: Date;
  submitterName?: string;
  submitterEmail?: string;
}

export interface SharedItem {
  id: string;
  type: 'note' | 'notebook' | 'task' | 'event' | 'file' | 'form';
  itemId: string;
  sharedBy: string;
  sharedWith: string;
  permissions: 'view' | 'edit' | 'admin';
  sharedAt: Date;
  acceptedAt?: Date;
  isAccepted: boolean;
}

export interface ProjectZone {
  id: string;
  name: string;
  description?: string;
  color: string;
  icon: string;
  noteIds: string[];
  taskIds: string[];
  eventIds: string[];
  fileIds: string[];
  formIds: string[];
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
  deletedAt?: Date;
}

export interface Shortcut {
  id: string;
  name: string;
  type: 'note' | 'notebook' | 'task' | 'event' | 'file' | 'form' | 'project' | 'tag';
  targetId: string;
  icon: string;
  color: string;
  order: number;
  createdAt: Date;
}

export interface AppSettings {
  theme: 'light' | 'dark' | 'auto';
  defaultNotebook: string;
  fontSize: 'small' | 'medium' | 'large';
  sortBy: 'updated' | 'created' | 'title';
  sortOrder: 'asc' | 'desc';
}

export type RootStackParamList = {
  MainTabs: undefined;
  NoteEditor: { noteId?: string; notebookId?: string };
  NotebookManager: undefined;
  TagManager: undefined;
  Settings: undefined;
  TaskEditor: { taskId?: string };
  EventEditor: { eventId?: string };
  FileViewer: { fileId: string };
  FileUpload: undefined;
  FormEditor: { formId?: string };
  FormViewer: { formId: string };
  ProjectZoneEditor: { projectId?: string };
  ProjectZoneViewer: { projectId: string };
  Calendar: undefined;
  SharedWithMe: undefined;
  TagViewer: { tagName: string };
};

export type MainTabParamList = {
  // Mobile tabs (simplified)
  Notes: undefined;
  Tasks: undefined;
  Events: undefined;
  Files: undefined;
  More: undefined;
};

export interface NavigationItem {
  id: string;
  name: string;
  icon: string;
  route?: keyof RootStackParamList;
  params?: any;
  type: 'shortcut' | 'section' | 'item';
  children?: NavigationItem[];
  count?: number;
}