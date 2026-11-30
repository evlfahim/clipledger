import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createWebServer } from './server.js';
import type { Server } from 'node:http';
import type { ClipLedgerCore } from 'clipledger-core';

describe('clipledger-web server', () => {
  let server: Server;
  let core: ClipLedgerCore;
  let base: string;

  beforeEach(async () => {
    const built = createWebServer({ dbPath: ':memory:' });
    server = built.server;
    core = built.core;
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    base = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    await new Promise(r => server.close(r));
    core.close();
  });

  it('serves index.html at /', async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('ClipLedger');
  });

  it('serves static assets', async () => {
    const res = await fetch(`${base}/static/app.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('javascript');
  });

  it('creates and lists entries via API', async () => {
    const res = await fetch(`${base}/api/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'hello web', source: 'test', url: 'https://example.com' }),
    });
    expect(res.status).toBe(201);
    const { entry } = await res.json();
    expect(entry.content).toBe('hello web');

    const list = await (await fetch(`${base}/api/entries`)).json();
    expect(list.entries).toHaveLength(1);
    expect(list.entries[0].source).toBe('test');
  });

  it('searches via API', async () => {
    await fetch(`${base}/api/entries`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: 'alpha' }) });
    await fetch(`${base}/api/entries`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: 'beta' }) });
    const data = await (await fetch(`${base}/api/entries?q=alp`)).json();
    expect(data.entries).toHaveLength(1);
    expect(data.entries[0].content).toBe('alpha');
  });

  it('pins and deletes entries', async () => {
    const { entry } = await (await fetch(`${base}/api/entries`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: 'pin me' }) })).json();
    const pinned = await (await fetch(`${base}/api/entries/${entry.id}/pin`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pinned: true }) })).json();
    expect(pinned.entry.pinned).toBe(true);
    const del = await (await fetch(`${base}/api/entries/${entry.id}`, { method: 'DELETE' })).json();
    expect(del.deleted).toBe(true);
  });

  it('toggles private mode', async () => {
    const data = await (await fetch(`${base}/api/private`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true }) })).json();
    expect(data.privateMode).toBe(true);
  });
});

describe('validation', () => {
  let server: Server;
  let core: ClipLedgerCore;
  let base: string;
  beforeEach(async () => {
    const built = createWebServer({ dbPath: ':memory:' });
    server = built.server; core = built.core;
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    const addr = server.address();
    base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
  });
  afterEach(async () => { await new Promise(r => server.close(r)); core.close(); });

  it('returns 400 for invalid regex', async () => {
    const res = await fetch(`${base}/api/entries?q=[`);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/regex/i);
  });
  it('returns 400 for malformed JSON body', async () => {
    const res = await fetch(`${base}/api/entries`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
    expect(res.status).toBe(400);
  });
  it('returns 400 for negative ttlMs', async () => {
    const res = await fetch(`${base}/api/entries`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: 'x', ttlMs: -5 }) });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/ttlMs/);
  });
  it('returns 400 for invalid limit', async () => {
    const res = await fetch(`${base}/api/entries?limit=abc`);
    expect(res.status).toBe(400);
  });
  it('returns 400 for missing content', async () => {
    const res = await fetch(`${base}/api/entries`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
    expect(res.status).toBe(400);
  });
});

describe('startWebServer EADDRINUSE', () => {
  it('rejects with a readable message', async () => {
    const { startWebServer } = await import('./server.js');
    const first = await startWebServer({ dbPath: ':memory:', port: 0, host: '127.0.0.1' });
    await expect(startWebServer({ dbPath: ':memory:', port: first.port, host: '127.0.0.1' }))
      .rejects.toThrow(/already in use/);
    await new Promise(r => first.server.close(r));
    first.core.close();
  });
});
