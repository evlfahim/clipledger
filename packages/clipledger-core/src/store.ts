import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import type { Entry, NewEntry } from './types.js';

export class ValidationError extends Error {
  constructor(message: string) { super(message); this.name = 'ValidationError'; }
}

function validateLimit(limit: unknown): void {
  if (limit == null) return;
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) {
    throw new ValidationError('limit must be a positive integer');
  }
}

function validateOffset(offset: unknown): void {
  if (offset == null) return;
  if (typeof offset !== 'number' || !Number.isInteger(offset) || offset < 0) {
    throw new ValidationError('offset must be a non-negative integer');
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'text',
  source TEXT,
  window_title TEXT,
  url TEXT,
  timestamp INTEGER NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_entries_timestamp ON entries(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_entries_content_type ON entries(content, type);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

interface Row {
  id: string;
  content: string;
  type: string;
  source: string | null;
  window_title: string | null;
  url: string | null;
  timestamp: number;
  pinned: number;
  expires_at: number | null;
}

function rowToEntry(r: Row): Entry {
  return {
    id: r.id,
    content: r.content,
    type: r.type as Entry['type'],
    source: r.source,
    windowTitle: r.window_title,
    url: r.url,
    timestamp: r.timestamp,
    pinned: r.pinned === 1,
    expiresAt: r.expires_at,
  };
}

export interface ListOptions {
  limit?: number;
  offset?: number;
  /** Filter by pinned state. */
  pinned?: boolean;
  /** Filter by expiry state (true = expired, false = not expired). */
  expired?: boolean;
  /** Filter by source app (case-insensitive exact match). */
  source?: string;
}

export interface SearchOptions extends ListOptions {
  /** Regex pattern (case-insensitive). Matches content, source, windowTitle and url. */
  pattern: string;
}

export interface AddEntryOptions {
  /** When true (default), an identical content+type entry is not re-inserted; the existing entry is returned. */
  dedupe?: boolean;
  /** Time-to-live in milliseconds; sets expiresAt = timestamp + ttlMs (unless expiresAt is already set). */
  ttlMs?: number;
}

export class ClipLedgerStore {
  private db: Database.Database;

  constructor(dbPath: string) {
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.exec(SCHEMA);
  }

  addEntry(input: NewEntry, opts: AddEntryOptions = {}): Entry {
    if (!input || typeof input.content !== 'string' || input.content.length === 0) {
      throw new Error('content is required');
    }
    const dedupe = opts.dedupe ?? true;
    const type = input.type ?? 'text';
    if (opts.ttlMs != null && (typeof opts.ttlMs !== 'number' || !isFinite(opts.ttlMs) || opts.ttlMs < 0)) {
      throw new ValidationError('ttlMs must be a non-negative number');
    }

    if (dedupe) {
      const existing = this.db.prepare(
        'SELECT * FROM entries WHERE content = ? AND type = ? ORDER BY timestamp DESC LIMIT 1'
      ).get(input.content, type) as Row | undefined;
      if (existing) return rowToEntry(existing);
    }

    const entry: Entry = {
      id: randomUUID(),
      content: input.content,
      type,
      source: input.source ?? null,
      windowTitle: input.windowTitle ?? null,
      url: input.url ?? null,
      timestamp: input.timestamp ?? Date.now(),
      pinned: input.pinned ?? false,
      expiresAt: input.expiresAt ?? (opts.ttlMs != null ? (input.timestamp ?? Date.now()) + opts.ttlMs : null),
    };
    this.db.prepare(
      `INSERT INTO entries (id, content, type, source, window_title, url, timestamp, pinned, expires_at)
       VALUES (@id, @content, @type, @source, @windowTitle, @url, @timestamp, @pinned, @expiresAt)`
    ).run({
      id: entry.id,
      content: entry.content,
      type: entry.type,
      source: entry.source,
      windowTitle: entry.windowTitle,
      url: entry.url,
      timestamp: entry.timestamp,
      pinned: entry.pinned ? 1 : 0,
      expiresAt: entry.expiresAt,
    });
    return entry;
  }

  getEntry(id: string): Entry | null {
    const row = this.db.prepare('SELECT * FROM entries WHERE id = ?').get(id) as Row | undefined;
    return row ? rowToEntry(row) : null;
  }

  private buildWhere(opts: ListOptions, now: number): { where: string; params: unknown[] } {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (opts.pinned != null) { clauses.push('pinned = ?'); params.push(opts.pinned ? 1 : 0); }
    if (opts.expired != null) {
      if (opts.expired) { clauses.push('expires_at IS NOT NULL AND expires_at <= ?'); params.push(now); }
      else { clauses.push('(expires_at IS NULL OR expires_at > ?)'); params.push(now); }
    }
    if (opts.source != null) { clauses.push('source IS NOT NULL AND lower(source) = lower(?)'); params.push(opts.source); }
    return { where: clauses.length ? 'WHERE ' + clauses.join(' AND ') : '', params };
  }

  list(opts: ListOptions = {}, now = Date.now()): Entry[] {
    validateLimit(opts.limit); validateOffset(opts.offset);
    const limit = opts.limit ?? 100;
    const offset = opts.offset ?? 0;
    const { where, params } = this.buildWhere(opts, now);
    const rows = this.db.prepare(
      `SELECT * FROM entries ${where} ORDER BY timestamp DESC LIMIT ? OFFSET ?`
    ).all(...params, limit, offset) as Row[];
    return rows.map(rowToEntry);
  }

  search(pattern: string, opts: Omit<ListOptions, 'pattern'> = {}, now = Date.now()): Entry[] {
    validateLimit(opts.limit); validateOffset(opts.offset);
    if (!pattern) return this.list(opts, now);
    let re: RegExp;
    try {
      re = new RegExp(pattern, 'i');
    } catch (err) {
      throw new ValidationError(`Invalid regex pattern: ${(err as Error).message}`);
    }
    const { where, params } = this.buildWhere(opts, now);
    const rows = this.db.prepare(
      `SELECT * FROM entries ${where} ORDER BY timestamp DESC`
    ).all(...params) as Row[];
    const matched = rows.filter(r =>
      re.test(r.content) ||
      (r.source != null && re.test(r.source)) ||
      (r.window_title != null && re.test(r.window_title)) ||
      (r.url != null && re.test(r.url))
    );
    const offset = opts.offset ?? 0;
    const limit = opts.limit ?? 100;
    return matched.slice(offset, offset + limit).map(rowToEntry);
  }

  pinEntry(id: string, pinned = true): Entry | null {
    const e = this.getEntry(id);
    if (!e) return null;
    this.db.prepare('UPDATE entries SET pinned = ? WHERE id = ?').run(pinned ? 1 : 0, id);
    return { ...e, pinned };
  }

  setExpiry(id: string, expiresAt: number | null): Entry | null {
    const e = this.getEntry(id);
    if (!e) return null;
    this.db.prepare('UPDATE entries SET expires_at = ? WHERE id = ?').run(expiresAt, id);
    return { ...e, expiresAt };
  }

  isExpired(entry: Entry, now = Date.now()): boolean {
    return entry.expiresAt != null && entry.expiresAt <= now;
  }

  purgeExpired(now = Date.now()): string[] {
    const rows = this.db.prepare(
      'SELECT id FROM entries WHERE expires_at IS NOT NULL AND expires_at <= ? AND pinned = 0'
    ).all(now) as { id: string }[];
    const ids = rows.map(r => r.id);
    const del = this.db.prepare('DELETE FROM entries WHERE id = ?');
    for (const id of ids) del.run(id);
    return ids;
  }

  deleteEntry(id: string): boolean {
    const res = this.db.prepare('DELETE FROM entries WHERE id = ?').run(id);
    return res.changes > 0;
  }

  exportAll(): ExportPayload {
    return { version: 1, exportedAt: Date.now(), entries: this.list({ limit: 100000 }) };
  }

  importAll(payload: ExportPayload | Entry[], opts: { dedupe?: boolean } = {}): ImportResult {
    const entries = Array.isArray(payload) ? payload : payload?.entries;
    if (!Array.isArray(entries)) throw new Error('Invalid import payload: expected { entries: [...] } or an array');
    const dedupe = opts.dedupe ?? true;
    let imported = 0, skipped = 0;
    const insert = this.db.prepare(
      `INSERT INTO entries (id, content, type, source, window_title, url, timestamp, pinned, expires_at)
       VALUES (@id, @content, @type, @source, @windowTitle, @url, @timestamp, @pinned, @expiresAt)`
    );
    const tx = this.db.transaction((list: Entry[]) => {
      for (const e of list) {
        if (!e || typeof e.content !== 'string' || !e.content) { skipped++; continue; }
        if (dedupe) {
          const existing = this.db.prepare(
            'SELECT id FROM entries WHERE content = ? AND type = ? LIMIT 1'
          ).get(e.content, e.type ?? 'text') as { id: string } | undefined;
          if (existing) { skipped++; continue; }
        }
        insert.run({
          id: e.id ?? randomUUID(),
          content: e.content,
          type: e.type ?? 'text',
          source: e.source ?? null,
          windowTitle: e.windowTitle ?? null,
          url: e.url ?? null,
          timestamp: e.timestamp ?? Date.now(),
          pinned: e.pinned ? 1 : 0,
          expiresAt: e.expiresAt ?? null,
        });
        imported++;
      }
    });
    tx(entries);
    return { imported, skipped };
  }

  getSetting(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    return row ? row.value : null;
  }

  setSetting(key: string, value: string): void {
    this.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  }

  close(): void {
    this.db.close();
  }
}

export interface ExportPayload {
  version: number;
  exportedAt: number;
  entries: Entry[];
}

export interface ImportResult {
  imported: number;
  skipped: number;
}
