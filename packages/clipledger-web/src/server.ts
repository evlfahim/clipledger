#!/usr/bin/env node
import { createServer, type Server, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createCore, ValidationError, type ClipLedgerCore } from 'clipledger-core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, '..', 'public');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

export interface WebServerOptions {
  dbPath?: string;
  port?: number;
  host?: string;
  core?: ClipLedgerCore;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(data);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 1_000_000) reject(new Error('body too large')); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

export function createWebServer(opts: WebServerOptions = {}): { server: Server; core: ClipLedgerCore } {
  const core = opts.core ?? createCore(opts.dbPath ?? ':memory:');

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const path = url.pathname;

      if (req.method === 'GET' && (path === '/' || path === '/index.html')) {
        const html = await readFile(join(PUBLIC_DIR, 'index.html'));
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }

      if (req.method === 'GET' && path.startsWith('/static/')) {
        const rel = normalize(path.slice('/static/'.length));
        if (rel.includes('..')) { res.writeHead(400); res.end('bad path'); return; }
        const file = join(PUBLIC_DIR, rel);
        const ext = file.slice(file.lastIndexOf('.'));
        const data = await readFile(file);
        res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
        res.end(data);
        return;
      }

      if (path.startsWith('/api/')) {
        await handleApi(req, res, url, core);
        return;
      }

      res.writeHead(404); res.end('not found');
    } catch (err) {
      if (err instanceof ValidationError) sendJson(res, 400, { error: err.message });
      else sendJson(res, 500, { error: (err as Error).message });
    }
  });

  return { server, core };
}

async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL, core: ClipLedgerCore): Promise<void> {
  const path = url.pathname;

  if (req.method === 'GET' && path === '/api/entries') {
    const q = url.searchParams;
    const opts: Record<string, unknown> = {};
    const pinned = q.get('pinned');
    if (pinned === 'true') opts.pinned = true;
    if (pinned === 'false') opts.pinned = false;
    const expired = q.get('expired');
    if (expired === 'true') opts.expired = true;
    if (expired === 'false') opts.expired = false;
    const source = q.get('source');
    if (source) opts.source = source;
    const limit = q.get('limit');
    if (limit != null) {
      const n = Number(limit);
      if (!Number.isInteger(n) || n < 1) throw new ValidationError('limit must be a positive integer');
      opts.limit = Math.min(500, n);
    }
    const offset = q.get('offset');
    if (offset != null) {
      const n = Number(offset);
      if (!Number.isInteger(n) || n < 0) throw new ValidationError('offset must be a non-negative integer');
      opts.offset = n;
    }
    const pattern = q.get('q');
    const entries = pattern ? core.search(pattern, opts as never) : core.list(opts as never);
    sendJson(res, 200, { entries, privateMode: core.isPrivateMode() });
    return;
  }

  if (req.method === 'POST' && path === '/api/entries') {
    let body: any;
    try { body = JSON.parse(await readBody(req) || '{}'); }
    catch (err) { sendJson(res, 400, { error: `Invalid JSON body: ${(err as Error).message}` }); return; }
    if (body == null || typeof body !== 'object' || Array.isArray(body)) { sendJson(res, 400, { error: 'JSON body must be an object' }); return; }
    if (body.ttlMs != null && (typeof body.ttlMs !== 'number' || !isFinite(body.ttlMs) || body.ttlMs < 0)) { sendJson(res, 400, { error: 'ttlMs must be a non-negative number' }); return; }
    if (body.content == null || typeof body.content !== 'string' || body.content.length === 0) { sendJson(res, 400, { error: 'content is required' }); return; }
    const entry = core.addEntry({
      content: body.content,
      type: body.type,
      source: body.source ?? null,
      windowTitle: body.windowTitle ?? null,
      url: body.url ?? null,
      pinned: body.pinned ?? false,
      expiresAt: body.expiresAt ?? null,
    }, { ttlMs: body.ttlMs });
    sendJson(res, 201, { entry });
    return;
  }

  const pinMatch = path.match(/^\/api\/entries\/([^/]+)\/pin$/);
  if (req.method === 'POST' && pinMatch) {
    const body = await readBody(req);
    let pinned = true;
    if (body) {
      try { pinned = JSON.parse(body).pinned ?? true; }
      catch (err) { sendJson(res, 400, { error: `Invalid JSON body: ${(err as Error).message}` }); return; }
    }
    const entry = core.pinEntry(pinMatch[1], pinned);
    if (!entry) { sendJson(res, 404, { error: 'not found' }); return; }
    sendJson(res, 200, { entry });
    return;
  }

  const delMatch = path.match(/^\/api\/entries\/([^/]+)$/);
  if (req.method === 'DELETE' && delMatch) {
    const ok = core.deleteEntry(delMatch[1]);
    sendJson(res, ok ? 200 : 404, { deleted: ok });
    return;
  }

  if (req.method === 'POST' && path === '/api/purge') {
    const ids = core.purgeExpired();
    sendJson(res, 200, { purged: ids });
    return;
  }

  if (req.method === 'GET' && path === '/api/private') {
    sendJson(res, 200, { privateMode: core.isPrivateMode() });
    return;
  }

  if (req.method === 'POST' && path === '/api/private') {
    let body: any;
    try { body = JSON.parse(await readBody(req) || '{}'); }
    catch (err) { sendJson(res, 400, { error: `Invalid JSON body: ${(err as Error).message}` }); return; }
    core.setPrivateMode(!!body.enabled);
    sendJson(res, 200, { privateMode: core.isPrivateMode() });
    return;
  }

  sendJson(res, 404, { error: 'not found' });
}

export function startWebServer(opts: WebServerOptions = {}): Promise<{ server: Server; core: ClipLedgerCore; port: number }> {
  const { server, core } = createWebServer(opts);
  const port = opts.port ?? 4173;
  const host = opts.host ?? '127.0.0.1';
  return new Promise((resolve, reject) => {
    server.once('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') reject(new Error(`Port ${port} is already in use (host ${host}). Set PORT or pass a different port.`));
      else reject(err);
    });
    server.listen(port, host, () => {
      const addr = server.address();
      const actual = typeof addr === 'object' && addr ? addr.port : port;
      resolve({ server, core, port: actual });
    });
  });
}

// CLI entry point
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const port = parseInt(process.env.PORT ?? '4173', 10) || 4173;
  const host = process.env.HOST ?? '127.0.0.1';
  const dbPath = process.env.CLIPLEDGER_DB ?? ':memory:';
  startWebServer({ dbPath, port, host }).then(({ port, server }) => {
    console.log(`ClipLedger web UI on http://${host}:${port}`);
    console.log(`DB: ${dbPath}`);
    process.on('SIGINT', () => { server.close(); process.exit(0); });
  }).catch((err) => {
    console.error(`clipledger-web: ${err.message}`);
    process.exit(1);
  });
}
