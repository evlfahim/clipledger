export const VERSION = '0.1.0';

export type { Entry, NewEntry, EntryType } from './types.js';
export { ClipLedgerStore } from './store.js';
export type { AddEntryOptions, ListOptions, SearchOptions } from './store.js';

import { ClipLedgerStore } from './store.js';
import type { AddEntryOptions } from './store.js';
import type { Entry, NewEntry } from './types.js';
import type { ListOptions, SearchOptions } from './store.js';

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
  close(): void;
}

export function createCore(dbPath = ':memory:'): ClipLedgerCore {
  const store = new ClipLedgerStore(dbPath);
  return {
    version: VERSION,
    addEntry: (input, opts) => store.addEntry(input, opts),
    list: (opts) => store.list(opts),
    search: (pattern, opts) => store.search(pattern, opts),
    getEntry: (id) => store.getEntry(id),
    deleteEntry: (id) => store.deleteEntry(id),
    pinEntry: (id, pinned) => store.pinEntry(id, pinned),
    setExpiry: (id, expiresAt) => store.setExpiry(id, expiresAt),
    isExpired: (entry, now) => store.isExpired(entry, now),
    purgeExpired: (now) => store.purgeExpired(now),
    close: () => store.close(),
  };
}
