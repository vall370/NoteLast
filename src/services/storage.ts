import AsyncStorage from '@react-native-async-storage/async-storage';
import { Note, Notebook, Tag, AppSettings, Task, Event, FileItem, Form, Shortcut, ProjectZone } from '../types';

const KEYS = {
  NOTES: 'notes',
  NOTEBOOKS: 'notebooks',
  TAGS: 'tags',
  SETTINGS: 'settings',
  TASKS: 'tasks',
  EVENTS: 'events',
  FILES: 'files',
  FORMS: 'forms',
  SHORTCUTS: 'shortcuts',
  PROJECTS: 'projects',
} as const;

export class StorageService {
  static async getNotes(): Promise<Note[]> {
    try {
      const data = await AsyncStorage.getItem(KEYS.NOTES);
      return data ? JSON.parse(data).map((note: any) => ({
        ...note,
        attachments: note.attachments || [],
        isPinned: note.isPinned || false,
        isDeleted: note.isDeleted || false,
        deletedAt: note.deletedAt ? new Date(note.deletedAt) : undefined,
        reminderDate: note.reminderDate ? new Date(note.reminderDate) : undefined,
        createdAt: new Date(note.createdAt),
        updatedAt: new Date(note.updatedAt),
      })) : [];
    } catch (error) {
      console.error('Error loading notes:', error);
      return [];
    }
  }

  static async saveNotes(notes: Note[]): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.NOTES, JSON.stringify(notes));
    } catch (error) {
      console.error('Error saving notes:', error);
    }
  }

  static async getNotebooks(): Promise<Notebook[]> {
    try {
      const data = await AsyncStorage.getItem(KEYS.NOTEBOOKS);
      return data ? JSON.parse(data).map((notebook: any) => ({
        ...notebook,
        createdAt: new Date(notebook.createdAt),
        updatedAt: new Date(notebook.updatedAt),
      })) : [];
    } catch (error) {
      console.error('Error loading notebooks:', error);
      return [];
    }
  }

  static async saveNotebooks(notebooks: Notebook[]): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.NOTEBOOKS, JSON.stringify(notebooks));
    } catch (error) {
      console.error('Error saving notebooks:', error);
    }
  }

  static async getTags(): Promise<Tag[]> {
    try {
      const data = await AsyncStorage.getItem(KEYS.TAGS);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error('Error loading tags:', error);
      return [];
    }
  }

  static async saveTags(tags: Tag[]): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.TAGS, JSON.stringify(tags));
    } catch (error) {
      console.error('Error saving tags:', error);
    }
  }

  static async getSettings(): Promise<AppSettings> {
    try {
      const data = await AsyncStorage.getItem(KEYS.SETTINGS);
      return data ? JSON.parse(data) : {
        theme: 'auto',
        defaultNotebook: '',
        fontSize: 'medium',
        sortBy: 'updated',
        sortOrder: 'desc',
      };
    } catch (error) {
      console.error('Error loading settings:', error);
      return {
        theme: 'auto',
        defaultNotebook: '',
        fontSize: 'medium',
        sortBy: 'updated',
        sortOrder: 'desc',
      };
    }
  }

  static async saveSettings(settings: AppSettings): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
    } catch (error) {
      console.error('Error saving settings:', error);
    }
  }

  static async getTasks(): Promise<Task[]> {
    try {
      const data = await AsyncStorage.getItem(KEYS.TASKS);
      return data ? JSON.parse(data).map((task: any) => ({
        ...task,
        dueDate: task.dueDate ? new Date(task.dueDate) : undefined,
        completedAt: task.completedAt ? new Date(task.completedAt) : undefined,
        createdAt: new Date(task.createdAt),
        updatedAt: new Date(task.updatedAt),
        deletedAt: task.deletedAt ? new Date(task.deletedAt) : undefined,
      })) : [];
    } catch (error) {
      console.error('Error loading tasks:', error);
      return [];
    }
  }

  static async saveTasks(tasks: Task[]): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.TASKS, JSON.stringify(tasks));
    } catch (error) {
      console.error('Error saving tasks:', error);
    }
  }

  static async getEvents(): Promise<Event[]> {
    try {
      const data = await AsyncStorage.getItem(KEYS.EVENTS);
      return data ? JSON.parse(data).map((event: any) => ({
        ...event,
        startDate: new Date(event.startDate),
        endDate: event.endDate ? new Date(event.endDate) : undefined,
        createdAt: new Date(event.createdAt),
        updatedAt: new Date(event.updatedAt),
        deletedAt: event.deletedAt ? new Date(event.deletedAt) : undefined,
      })) : [];
    } catch (error) {
      console.error('Error loading events:', error);
      return [];
    }
  }

  static async saveEvents(events: Event[]): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.EVENTS, JSON.stringify(events));
    } catch (error) {
      console.error('Error saving events:', error);
    }
  }

  static async getFiles(): Promise<FileItem[]> {
    try {
      const data = await AsyncStorage.getItem(KEYS.FILES);
      return data ? JSON.parse(data).map((file: any) => ({
        ...file,
        createdAt: new Date(file.createdAt),
        updatedAt: new Date(file.updatedAt),
        deletedAt: file.deletedAt ? new Date(file.deletedAt) : undefined,
      })) : [];
    } catch (error) {
      console.error('Error loading files:', error);
      return [];
    }
  }

  static async saveFiles(files: FileItem[]): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.FILES, JSON.stringify(files));
    } catch (error) {
      console.error('Error saving files:', error);
    }
  }

  static async getForms(): Promise<Form[]> {
    try {
      const data = await AsyncStorage.getItem(KEYS.FORMS);
      return data ? JSON.parse(data).map((form: any) => ({
        ...form,
        createdAt: new Date(form.createdAt),
        updatedAt: new Date(form.updatedAt),
        deletedAt: form.deletedAt ? new Date(form.deletedAt) : undefined,
        responses: form.responses?.map((response: any) => ({
          ...response,
          submittedAt: new Date(response.submittedAt),
        })) || [],
      })) : [];
    } catch (error) {
      console.error('Error loading forms:', error);
      return [];
    }
  }

  static async saveForms(forms: Form[]): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.FORMS, JSON.stringify(forms));
    } catch (error) {
      console.error('Error saving forms:', error);
    }
  }

  static async getShortcuts(): Promise<Shortcut[]> {
    try {
      const data = await AsyncStorage.getItem(KEYS.SHORTCUTS);
      return data ? JSON.parse(data).map((shortcut: any) => ({
        ...shortcut,
        createdAt: new Date(shortcut.createdAt),
      })).sort((a: Shortcut, b: Shortcut) => a.order - b.order) : [];
    } catch (error) {
      console.error('Error loading shortcuts:', error);
      return [];
    }
  }

  static async saveShortcuts(shortcuts: Shortcut[]): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.SHORTCUTS, JSON.stringify(shortcuts));
    } catch (error) {
      console.error('Error saving shortcuts:', error);
    }
  }

  static async getProjects(): Promise<ProjectZone[]> {
    try {
      const data = await AsyncStorage.getItem(KEYS.PROJECTS);
      return data ? JSON.parse(data).map((project: any) => ({
        ...project,
        createdAt: new Date(project.createdAt),
        updatedAt: new Date(project.updatedAt),
        deletedAt: project.deletedAt ? new Date(project.deletedAt) : undefined,
      })) : [];
    } catch (error) {
      console.error('Error loading projects:', error);
      return [];
    }
  }

  static async saveProjects(projects: ProjectZone[]): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.PROJECTS, JSON.stringify(projects));
    } catch (error) {
      console.error('Error saving projects:', error);
    }
  }

  static async clearAllData(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([
        KEYS.NOTES, 
        KEYS.NOTEBOOKS, 
        KEYS.TAGS, 
        KEYS.SETTINGS, 
        KEYS.TASKS, 
        KEYS.EVENTS,
        KEYS.FILES,
        KEYS.FORMS,
        KEYS.SHORTCUTS,
        KEYS.PROJECTS
      ]);
    } catch (error) {
      console.error('Error clearing data:', error);
    }
  }
}