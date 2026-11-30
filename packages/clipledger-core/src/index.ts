export const VERSION = '0.1.0';

export type { Entry, NewEntry, EntryType } from './types.js';
export { maskSensitive, isSensitive } from './masking.js';
export { ClipLedgerStore, ValidationError } from './store.js';
export type { ExportPayload, ImportResult } from './store.js';
export type { AddEntryOptions, ListOptions, SearchOptions } from './store.js';

import { ClipLedgerStore } from './store.js';
import type { AddEntryOptions } from './store.js';
import type { Entry, NewEntry } from './types.js';
import type { ListOptions, SearchOptions, ExportPayload, ImportResult } from './store.js';
import { maskSensitive } from './masking.js';

export interface ClipLedgerCore {
  readonly version: string;
  addEntry(input: NewEntry, opts?: AddEntryOptions): Entry;
  list(opts?: ListOptions): Entry[];
  search(pattern: string, opts?: Omit<ListOptions, 'pattern'>): Entry[];
  getEntry(id: string): Entry | null;
  deleteEntry(id: string): boolean;
  pinEntry(id: string, pinned?: boolean): Entry | null;
  setExpiry(id: string, expiresAt: number | null): Entry | null;
  isExpired(entry: Entry, now?: number): boolean;
  purgeExpired(now?: number): string[];
  exportAll(): ExportPayload;
  importAll(payload: ExportPayload | Entry[], opts?: { dedupe?: boolean }): ImportResult;
  setPrivateMode(enabled: boolean): void;
  isPrivateMode(): boolean;
  close(): void;
}

export function createCore(dbPath = ':memory:'): ClipLedgerCore {
  const store = new ClipLedgerStore(dbPath);
  const readPrivate = () => store.getSetting('privateMode') === 'true';
  let privateMode = readPrivate();
  const mask = (e: Entry): Entry => privateMode ? { ...e, content: maskSensitive(e.content) } : e;
  const maskAll = (es: Entry[]): Entry[] => es.map(mask);
  return {
    version: VERSION,
    addEntry: (input, opts) => mask(store.addEntry(input, opts)),
    list: (opts) => maskAll(store.list(opts)),
    search: (pattern, opts) => maskAll(store.search(pattern, opts)),
    getEntry: (id) => { const e = store.getEntry(id); return e ? mask(e) : null; },
    deleteEntry: (id) => store.deleteEntry(id),
    pinEntry: (id, pinned) => { const e = store.pinEntry(id, pinned); return e ? mask(e) : null; },
    setExpiry: (id, expiresAt) => { const e = store.setExpiry(id, expiresAt); return e ? mask(e) : null; },
    isExpired: (entry, now) => store.isExpired(entry, now),
    purgeExpired: (now) => store.purgeExpired(now),
    exportAll: () => { const p = store.exportAll(); return { ...p, entries: maskAll(p.entries) }; },
    importAll: (payload, opts) => store.importAll(payload, opts),
    setPrivateMode: (enabled) => { privateMode = enabled; store.setSetting('privateMode', enabled ? 'true' : 'false'); },
    isPrivateMode: () => { privateMode = readPrivate(); return privateMode; },
    close: () => store.close(),
  };
}
