import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = join(fileURLToPath(import.meta.url), '..', '..', 'dist', 'cli.js');

describe('clipledger CLI', () => {
  let dir: string;
  let db: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'clipledger-test-'));
    db = join(dir, 'test.db');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const run = (args: string[]) =>
    execFileSync(process.execPath, [cli, ...args], { env: { ...process.env, CLIPLEDGER_DB: db }, encoding: 'utf8' });

  it('imports clipledger-core', () => {
    expect(run(['version']).trim()).toBeTruthy();
  });

  it('add then list round-trips an entry', () => {
    const out = run(['add', 'hello world', '--source', 'editor', '--url', 'https://example.com']);
    expect(out).toMatch(/added /);
    const list = run(['list']);
    expect(list).toContain('hello world');
    expect(list).toContain('editor');
  });

  it('search finds entries by regex', () => {
    run(['add', 'alpha beta']);
    const out = run(['search', '^alpha']);
    expect(out).toContain('alpha beta');
  });

  it('pin and unpin work by id', () => {
    const add = run(['add', 'pin me']);
    const id = add.match(/added (\S+)/)![1];
    expect(run(['pin', id])).toContain('pinned');
    expect(run(['unpin', id])).toContain('unpinned');
  });

  it('import round-trips an export file', () => {
    const { writeFileSync } = require('node:fs') as typeof import('node:fs');
    run(['add', 'roundtrip me', '--source', 'editor']);
    const file = join(dir, 'export.json');
    run(['export', '--file', file]);
    // fresh db
    const db2 = join(dir, 'fresh.db');
    execFileSync(process.execPath, [cli, 'import', file, '--db', db2], { encoding: 'utf8' });
    const list = execFileSync(process.execPath, [cli, 'list', '--db', db2], { encoding: 'utf8' });
    expect(list).toContain('roundtrip me');
  });

  it('export emits JSON with entries', () => {
    run(['add', 'export me']);
    const out = run(['export']);
    const parsed = JSON.parse(out);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0].content).toBe('export me');
  });
});

describe('list --json shape', () => {
  it('emits {entries, privateMode}', () => {
    const dir = mkdtempSync(join(tmpdir(), 'clipledger-json-'));
    const db = join(dir, 't.db');
    const env = { ...process.env, CLIPLEDGER_DB: db };
    const cli = join(fileURLToPath(import.meta.url), '..', '..', 'dist', 'cli.js');
    execFileSync(process.execPath, [cli, 'add', 'json shape'], { env, encoding: 'utf8' });
    const out = execFileSync(process.execPath, [cli, 'list', '--json'], { env, encoding: 'utf8' });
    const parsed = JSON.parse(out);
    expect(Array.isArray(parsed.entries)).toBe(true);
    expect(parsed.privateMode).toBe(false);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('expire with missing id', () => {
  it('errors cleanly instead of purging', () => {
    const dir = mkdtempSync(join(tmpdir(), 'clipledger-exp-'));
    const db = join(dir, 't.db');
    const env = { ...process.env, CLIPLEDGER_DB: db };
    const cli = join(fileURLToPath(import.meta.url), '..', '..', 'dist', 'cli.js');
    execFileSync(process.execPath, [cli, 'add', 'x', '--ttl', '1'], { env, encoding: 'utf8' });
    let err: any;
    try { execFileSync(process.execPath, [cli, 'expire', '--ttl', '5000'], { env, encoding: 'utf8', stdio: 'pipe' }); }
    catch (e) { err = e; }
    expect(err).toBeTruthy();
    expect(String(err.stderr)).toMatch(/id required/);
    rmSync(dir, { recursive: true, force: true });
  });
});
