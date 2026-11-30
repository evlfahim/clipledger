#!/usr/bin/env node
/**
 * Seed a demo database with sample clipboard entries.
 * Usage: node scripts/seed-demo.mjs [dbPath]
 * Defaults to ~/.clipledger/demo.db
 */
import { createCore } from 'clipledger-core';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { mkdirSync } from 'node:fs';

const dbPath = process.argv[2] ?? join(homedir(), '.clipledger', 'demo.db');
if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
const core = createCore(dbPath);

const samples = [
  { content: 'npm install clipledger-core', source: 'terminal', windowTitle: 'zsh', url: null },
  { content: 'password=hunter2-demo-token', source: 'browser', windowTitle: 'Login — Example', url: 'https://example.com/login' },
  { content: 'https://github.com/example/clipledger', source: 'browser', windowTitle: 'clipledger', url: 'https://github.com/example/clipledger' },
  { content: 'const greeting = "hello world";', source: 'editor', windowTitle: 'app.ts', url: null },
  { content: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature-demo', source: 'terminal', windowTitle: 'auth', url: null },
  { content: '/Users/demo/projects/clipledger/README.md', type: 'path', source: 'finder', windowTitle: 'Finder', url: null },
  { content: 'Pinned: meeting notes — 2026-11-30', source: 'notes', windowTitle: 'Notes', url: null, pinned: true },
  { content: 'temporary snippet that expires soon', source: 'editor', windowTitle: 'scratch.txt', url: null, ttlMs: 60_000 },
];

let added = 0;
for (const s of samples) {
  const { ttlMs, ...rest } = s;
  const before = core.list({ limit: 1000 }).length;
  core.addEntry(rest, { ttlMs, dedupe: true });
  const after = core.list({ limit: 1000 }).length;
  if (after > before) added++;
}
console.log(`Seeded ${added} demo entries into ${dbPath}`);
console.log(`Run: clipledger list --db ${dbPath}`);
core.close();
