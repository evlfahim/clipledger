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

describe('capture/ingest with provenance and dedupe', () => {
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

  it('stores provenance (source app, window title, URL)', () => {
    const e = store.addEntry({
      content: 'hello',
      source: 'firefox',
      windowTitle: 'Example - Firefox',
      url: 'https://example.com',
    });
    const got = store.getEntry(e.id);
    expect(got?.source).toBe('firefox');
    expect(got?.windowTitle).toBe('Example - Firefox');
    expect(got?.url).toBe('https://example.com');
  });

  it('dedupes identical content+type by default', () => {
    const a = store.addEntry({ content: 'dup', source: 'app1' });
    const b = store.addEntry({ content: 'dup', source: 'app2' });
    expect(b.id).toBe(a.id);
    expect(store.list().length).toBe(1);
  });

  it('does not dedupe across different types', () => {
    store.addEntry({ content: 'x', type: 'text' });
    store.addEntry({ content: 'x', type: 'html' });
    expect(store.list().length).toBe(2);
  });

  it('dedupe:false inserts duplicates', () => {
    store.addEntry({ content: 'dup' });
    store.addEntry({ content: 'dup' }, { dedupe: false });
    expect(store.list().length).toBe(2);
  });
});

describe('pin/unpin and expiry', () => {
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

  it('pins and unpins an entry', () => {
    const e = store.addEntry({ content: 'p' });
    expect(store.pinEntry(e.id, true)?.pinned).toBe(true);
    expect(store.getEntry(e.id)?.pinned).toBe(true);
    expect(store.pinEntry(e.id, false)?.pinned).toBe(false);
    expect(store.pinEntry('nope')).toBeNull();
  });

  it('sets expiresAt via ttlMs', () => {
    const e = store.addEntry({ content: 't', timestamp: 1000 }, { ttlMs: 500 });
    expect(e.expiresAt).toBe(1500);
  });

  it('explicit expiresAt wins over ttlMs', () => {
    const e = store.addEntry({ content: 't2', timestamp: 1000, expiresAt: 9999 }, { ttlMs: 500 });
    expect(e.expiresAt).toBe(9999);
  });

  it('setExpiry updates and clears expiry', () => {
    const e = store.addEntry({ content: 's' });
    expect(store.setExpiry(e.id, 1234)?.expiresAt).toBe(1234);
    expect(store.setExpiry(e.id, null)?.expiresAt).toBeNull();
    expect(store.setExpiry('nope', 1)).toBeNull();
  });

  it('isExpired compares against now', () => {
    const e = store.addEntry({ content: 'i', expiresAt: 100 });
    expect(store.isExpired(e, 100)).toBe(true);
    expect(store.isExpired(e, 99)).toBe(false);
    expect(store.isExpired({ ...e, expiresAt: null })).toBe(false);
  });

  it('purgeExpired removes stale unpinned entries, keeps pinned and fresh', () => {
    const stale = store.addEntry({ content: 'stale', expiresAt: 100 });
    const pinnedStale = store.addEntry({ content: 'pinned-stale', expiresAt: 100, pinned: true });
    const fresh = store.addEntry({ content: 'fresh', expiresAt: 9999 });
    const noExp = store.addEntry({ content: 'no-exp' });
    const purged = store.purgeExpired(500);
    expect(purged).toContain(stale.id);
    expect(purged).not.toContain(pinnedStale.id);
    expect(purged).not.toContain(fresh.id);
    expect(purged).not.toContain(noExp.id);
    expect(store.getEntry(stale.id)).toBeNull();
    expect(store.getEntry(pinnedStale.id)).not.toBeNull();
  });
});

describe('search and filters', () => {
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

  it('searches content case-insensitively with regex', () => {
    store.addEntry({ content: 'Hello World', dedupe: false });
    store.addEntry({ content: 'goodbye', dedupe: false });
    expect(store.search('hello').length).toBe(1);
    expect(store.search('^good', { limit: 10 }).length).toBe(1);
    expect(store.search('(hello|goodbye)').length).toBe(2);
  });

  it('searches source, windowTitle and url', () => {
    store.addEntry({ content: 'a', source: 'Chrome', windowTitle: 'Docs', url: 'https://x.com/a', dedupe: false });
    store.addEntry({ content: 'b', source: 'Terminal', dedupe: false });
    expect(store.search('chrome').length).toBe(1);
    expect(store.search('docs').length).toBe(1);
    expect(store.search('x\\.com').length).toBe(1);
  });

  it('throws on invalid regex', () => {
    expect(() => store.search('(')).toThrow(/Invalid regex/);
  });

  it('filters by pinned, expired and source', () => {
    const now = Date.now();
    store.addEntry({ content: 'pinned', pinned: true, expiresAt: now - 1000, dedupe: false });
    store.addEntry({ content: 'stale', expiresAt: now - 1000, dedupe: false });
    store.addEntry({ content: 'fresh', expiresAt: now + 10000, source: 'AppA', dedupe: false });
    expect(store.list({ pinned: true }).map(e => e.content)).toEqual(['pinned']);
    expect(store.list({ expired: true }).map(e => e.content).sort()).toEqual(['pinned', 'stale']);
    expect(store.list({ expired: false }).map(e => e.content)).toEqual(['fresh']);
    expect(store.list({ source: 'appa' }).map(e => e.content)).toEqual(['fresh']);
  });

  it('search respects filters and limit/offset', () => {
    for (let i = 0; i < 5; i++) store.addEntry({ content: `item${i}`, timestamp: i, dedupe: false });
    expect(store.search('item', { limit: 2 }).length).toBe(2);
    expect(store.search('item', { offset: 4 }).length).toBe(1);
  });
});

describe('settings persistence', () => {
  it('persists privateMode across store instances', () => {
    const dir = mkdtempSync(join(tmpdir(), 'clipledger-settings-'));
    const path = join(dir, 'test.db');
    const s1 = new ClipLedgerStore(path);
    s1.setSetting('privateMode', 'true');
    s1.close();
    const s2 = new ClipLedgerStore(path);
    expect(s2.getSetting('privateMode')).toBe('true');
    s2.close();
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('validation', () => {
  it('rejects negative ttlMs', () => {
    const s = new ClipLedgerStore(':memory:');
    expect(() => s.addEntry({ content: 'x' }, { ttlMs: -1 })).toThrow(/ttlMs/);
    s.close();
  });
  it('rejects invalid limit', () => {
    const s = new ClipLedgerStore(':memory:');
    expect(() => s.list({ limit: 0 })).toThrow(/limit/);
    expect(() => s.list({ limit: 1.5 })).toThrow(/limit/);
    s.close();
  });
  it('rejects invalid regex', () => {
    const s = new ClipLedgerStore(':memory:');
    expect(() => s.search('[')).toThrow(/regex/i);
    s.close();
  });
});
