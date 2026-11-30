#!/usr/bin/env node
import { createCore } from 'clipledger-core';
import type { Entry } from 'clipledger-core';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const VERSION = '0.1.0';

function defaultDbPath(): string {
  const env = process.env.CLIPLEDGER_DB;
  if (env) return env;
  return join(homedir(), '.clipledger', 'history.db');
}

function parseArgs(argv: string[]): { positional: string[]; flags: Record<string, string | boolean> } {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) { flags[key] = next; i++; }
      else flags[key] = true;
    } else positional.push(a);
  }
  return { positional, flags };
}

function fmtTime(ts: number): string {
  return new Date(ts).toISOString();
}

function printEntry(e: Entry): void {
  const pin = e.pinned ? ' [pinned]' : '';
  const exp = e.expiresAt != null ? ` [expires ${fmtTime(e.expiresAt)}]` : '';
  const src = e.source ? ` (${e.source})` : '';
  const url = e.url ? ` <${e.url}>` : '';
  console.log(`${e.id.slice(0, 8)}  ${fmtTime(e.timestamp)}${pin}${exp}${src}${url}`);
  console.log(`  ${e.content.length > 200 ? e.content.slice(0, 200) + '…' : e.content}`);
}

function printJson(entries: Entry[], core: ReturnType<typeof createCore>): void {
  console.log(JSON.stringify({ entries, privateMode: core.isPrivateMode() }, null, 2));
}

function usage(): void {
  console.log(`clipledger v${VERSION} — offline clipboard history

Usage:
  clipledger add <content> [--type text|html|image|path] [--source APP] [--title T] [--url U] [--ttl MS] [--pin] [--no-dedupe]
  clipledger list [--pinned|--unpinned] [--expired|--fresh] [--source APP] [--limit N] [--offset N] [--json]
  clipledger search <pattern> [--pinned|--unpinned] [--source APP] [--limit N] [--json]
  clipledger pin <id> | clipledger unpin <id>
  clipledger expire [--purge] | clipledger expire <id> --ttl MS | clipledger expire <id> --clear
  clipledger export [--file PATH]
  clipledger import <file> [--no-dedupe]
  clipledger delete <id>
  clipledger private [on|off]

Options: --db PATH (or CLIPLEDGER_DB env)
`);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const { positional, flags } = parseArgs(argv.slice(1));

  const dbPath = typeof flags.db === 'string' ? flags.db : defaultDbPath();
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
  const core = createCore(dbPath);

  try {
    switch (cmd) {
      case undefined:
      case 'help':
      case '--help':
        usage();
        return;
      case 'version':
      case '--version':
        console.log(VERSION);
        return;
      case 'add': {
        const content = positional[0];
        if (!content) { console.error('add: content required'); process.exitCode = 1; return; }
        const type = (typeof flags.type === 'string' ? flags.type : 'text') as Entry['type'];
        const ttlMs = typeof flags.ttl === 'string' ? Number(flags.ttl) : undefined;
        if (ttlMs != null && (!isFinite(ttlMs) || ttlMs < 0)) { console.error('add: --ttl must be a non-negative number'); process.exitCode = 1; return; }
        const entry = core.addEntry(
          {
            content,
            type,
            source: typeof flags.source === 'string' ? flags.source : null,
            windowTitle: typeof flags.title === 'string' ? flags.title : null,
            url: typeof flags.url === 'string' ? flags.url : null,
            pinned: flags.pin === true,
          },
          { dedupe: flags['no-dedupe'] !== true, ttlMs: ttlMs != null && !isNaN(ttlMs) ? ttlMs : undefined }
        );
        console.log(`added ${entry.id}`);
        return;
      }
      case 'list': {
        const opts: Record<string, unknown> = {};
        if (flags.pinned === true) opts.pinned = true;
        if (flags.unpinned === true) opts.pinned = false;
        if (flags.expired === true) opts.expired = true;
        if (flags.fresh === true) opts.expired = false;
        if (typeof flags.source === 'string') opts.source = flags.source;
        if (typeof flags.limit === 'string') {
          const n = Number(flags.limit);
          if (!Number.isInteger(n) || n < 1) { console.error('list: --limit must be a positive integer'); process.exitCode = 1; return; }
          opts.limit = n;
        }
        if (typeof flags.offset === 'string') {
          const n = Number(flags.offset);
          if (!Number.isInteger(n) || n < 0) { console.error('list: --offset must be a non-negative integer'); process.exitCode = 1; return; }
          opts.offset = n;
        }
        const entries = core.list(opts as never);
        if (flags.json === true) printJson(entries, core);
        else if (entries.length === 0) console.log('(no entries)');
        else entries.forEach(printEntry);
        return;
      }
      case 'search': {
        const pattern = positional[0];
        if (!pattern) { console.error('search: pattern required'); process.exitCode = 1; return; }
        const opts: Record<string, unknown> = {};
        if (flags.pinned === true) opts.pinned = true;
        if (flags.unpinned === true) opts.pinned = false;
        if (typeof flags.source === 'string') opts.source = flags.source;
        if (typeof flags.limit === 'string') {
          const n = Number(flags.limit);
          if (!Number.isInteger(n) || n < 1) { console.error('search: --limit must be a positive integer'); process.exitCode = 1; return; }
          opts.limit = n;
        }
        let entries;
        try { entries = core.search(pattern, opts as never); }
        catch (err) { console.error(`search: ${(err as Error).message}`); process.exitCode = 1; return; }
        if (flags.json === true) printJson(entries, core);
        else if (entries.length === 0) console.log('(no matches)');
        else entries.forEach(printEntry);
        return;
      }
      case 'pin':
      case 'unpin': {
        const id = positional[0];
        if (!id) { console.error(`${cmd}: id required`); process.exitCode = 1; return; }
        const e = core.pinEntry(id, cmd === 'pin');
        if (!e) { console.error(`not found: ${id}`); process.exitCode = 1; return; }
        console.log(`${cmd}ned ${e.id}`);
        return;
      }
      case 'expire': {
        if (flags.purge === true) {
          const ids = core.purgeExpired();
          console.log(`purged ${ids.length} expired entr${ids.length === 1 ? 'y' : 'ies'}`);
          return;
        }
        const id = positional[0];
        if (!id) { console.error('expire: id required (or use --purge)'); process.exitCode = 1; return; }
        if (flags.clear === true) {
          const e = core.setExpiry(id, null);
          if (!e) { console.error(`not found: ${id}`); process.exitCode = 1; return; }
          console.log(`cleared expiry on ${e.id}`);
          return;
        }
        if (typeof flags.ttl === 'string') {
          const ttl = Number(flags.ttl);
          if (isNaN(ttl) || ttl < 0) { console.error('expire: --ttl must be a non-negative number'); process.exitCode = 1; return; }
          const e = core.setExpiry(id, Date.now() + ttl);
          if (!e) { console.error(`not found: ${id}`); process.exitCode = 1; return; }
          console.log(`set expiry on ${e.id} (${fmtTime(e.expiresAt!)})`);
          return;
        }
        console.error('expire: use --purge, --ttl MS, or --clear');
        process.exitCode = 1;
        return;
      }
      case 'export': {
        const payload = JSON.stringify(core.exportAll(), null, 2);
        if (typeof flags.file === 'string') {
          const { writeFileSync } = await import('node:fs');
          writeFileSync(flags.file, payload);
          console.log(`exported ${JSON.parse(payload).entries.length} entries to ${flags.file}`);
        } else {
          console.log(payload);
        }
        return;
      }
      case 'import': {
        const file = positional[0] ?? (typeof flags.file === 'string' ? flags.file : undefined);
        if (!file) { console.error('import: file required'); process.exitCode = 1; return; }
        const { readFileSync } = await import('node:fs');
        let payload: unknown;
        try { payload = JSON.parse(readFileSync(file, 'utf8')); }
        catch (err) { console.error(`import: invalid JSON: ${(err as Error).message}`); process.exitCode = 1; return; }
        const res = core.importAll(payload as never, { dedupe: flags['no-dedupe'] !== true });
        console.log(`imported ${res.imported} entries (${res.skipped} skipped)`);
        return;
      }
      case 'delete': {
        const id = positional[0];
        if (!id) { console.error('delete: id required'); process.exitCode = 1; return; }
        const ok = core.deleteEntry(id);
        console.log(ok ? `deleted ${id}` : `not found: ${id}`);
        if (!ok) process.exitCode = 1;
        return;
      }
      case 'private': {
        const arg = positional[0];
        if (arg === 'on') { core.setPrivateMode(true); console.log('private mode on'); }
        else if (arg === 'off') { core.setPrivateMode(false); console.log('private mode off'); }
        else console.log(`private mode: ${core.isPrivateMode() ? 'on' : 'off'}`);
        return;
      }
      default:
        console.error(`unknown command: ${cmd}`);
        usage();
        process.exitCode = 1;
    }
  } finally {
    core.close();
  }
}

main().catch(err => { console.error(err.message ?? err); process.exit(1); });
