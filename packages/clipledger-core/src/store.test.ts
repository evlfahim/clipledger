import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ClipLedgerStore } from './store.js';

describe('ClipLedgerStore', () => {
  let dir: string;
  let store: ClipLedgerStore;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'clipledger-'));
    store = new ClipLedgerStore(join(dir, 'test.db'));
  });

  afterEach(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('adds and retrieves an entry', () => {
    const e = store.addEntry({ content: 'hello', source: 'terminal', url: 'https://x' });
    expect(e.id).toBeTruthy();
    expect(e.type).toBe('text');
    expect(e.pinned).toBe(false);
    const got = store.getEntry(e.id);
    expect(got?.content).toBe('hello');
    expect(got?.source).toBe('terminal');
    expect(got?.url).toBe('https://x');
  });

  it('rejects empty content', () => {
    expect(() => store.addEntry({ content: '' })).toThrow();
  });

  it('lists entries newest first with limit/offset', () => {
    for (let i = 0; i < 5; i++) store.addEntry({ content: `c${i}`, timestamp: i });
    const all = store.list();
    expect(all.map(e => e.content)).toEqual(['c4', 'c3', 'c2', 'c1', 'c0']);
    expect(store.list({ limit: 2 }).map(e => e.content)).toEqual(['c4', 'c3']);
    expect(store.list({ limit: 2, offset: 2 }).map(e => e.content)).toEqual(['c2', 'c1']);
  });

  it('deletes entries', () => {
    const e = store.addEntry({ content: 'x' });
    expect(store.deleteEntry(e.id)).toBe(true);
    expect(store.getEntry(e.id)).toBeNull();
    expect(store.deleteEntry(e.id)).toBe(false);
  });

  it('persists across reopen', () => {
    const e = store.addEntry({ content: 'persist', pinned: true, expiresAt: 123 });
    store.close();
    const store2 = new ClipLedgerStore(join(dir, 'test.db'));
    const got = store2.getEntry(e.id);
    expect(got?.content).toBe('persist');
    expect(got?.pinned).toBe(true);
    expect(got?.expiresAt).toBe(123);
    store2.close();
    store = new ClipLedgerStore(join(dir, 'test.db'));
  });
});
