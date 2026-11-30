import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import type { Entry, NewEntry } from './types.js';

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

export class ClipLedgerStore {
  private db: Database.Database;

  constructor(dbPath: string) {
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.exec(SCHEMA);
  }

  addEntry(input: NewEntry): Entry {
    if (!input || typeof input.content !== 'string' || input.content.length === 0) {
      throw new Error('content is required');
    }
    const entry: Entry = {
      id: randomUUID(),
      content: input.content,
      type: input.type ?? 'text',
      source: input.source ?? null,
      windowTitle: input.windowTitle ?? null,
      url: input.url ?? null,
      timestamp: input.timestamp ?? Date.now(),
      pinned: input.pinned ?? false,
      expiresAt: input.expiresAt ?? null,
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

  list(opts: { limit?: number; offset?: number } = {}): Entry[] {
    const limit = opts.limit ?? 100;
    const offset = opts.offset ?? 0;
    const rows = this.db.prepare(
      'SELECT * FROM entries ORDER BY timestamp DESC LIMIT ? OFFSET ?'
    ).all(limit, offset) as Row[];
    return rows.map(rowToEntry);
  }

  deleteEntry(id: string): boolean {
    const res = this.db.prepare('DELETE FROM entries WHERE id = ?').run(id);
    return res.changes > 0;
  }

  close(): void {
    this.db.close();
  }
}
