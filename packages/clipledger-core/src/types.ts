export type EntryType = 'text' | 'html' | 'image' | 'path';

export interface Entry {
  id: string;
  content: string;
  type: EntryType;
  source: string | null;
  windowTitle: string | null;
  url: string | null;
  timestamp: number;
  pinned: boolean;
  expiresAt: number | null;
}

export interface NewEntry {
  content: string;
  type?: EntryType;
  source?: string | null;
  windowTitle?: string | null;
  url?: string | null;
  timestamp?: number;
  pinned?: boolean;
  expiresAt?: number | null;
}
