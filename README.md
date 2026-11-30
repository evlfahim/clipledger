# ClipLedger

**Offline-first clipboard history that records not just *what* you copied but *where it came from* — with pinned snippets, per-entry expiry and provenance.**

![ClipLedger desktop](docs/screenshots/desktop.png)

![ClipLedger mobile](docs/screenshots/mobile.png)

Fully offline: local SQLite storage, no paid services, no network required.

## Why ClipLedger?

Most clipboard managers store a pile of snippets and forget the rest. ClipLedger keeps the **provenance** — source app, window title, URL, timestamp — alongside every entry, and gives you lifecycle control with pins and expiry.

| | ClipLedger | GNOME Clipboard History / Ringboard | SyncClipboard | TieZ Clipboard | Windows 11 Clipboard History for Linux |
|---|---|---|---|---|---|
| Provenance (source app / window / URL) | ✅ | ❌ | ⚠️ weak | ❌ | ❌ |
| Per-entry expiry (TTL) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Pinned snippets | ✅ | ⚠️ | ⚠️ | ⚠️ | ⚠️ |
| Search (regex) | ✅ | ⚠️ | ✅ | ✅ | ⚠️ |
| Private mode / masking | ✅ | ❌ | ❌ | ❌ | ❌ |
| Offline-first, local store | ✅ | ✅ | ⚠️ sync-heavy | ✅ | ✅ |

## Features

- Local-first SQLite store of clipboard entries (text, HTML, images, file paths)
- Provenance capture: source app, window title, URL, timestamp, copy context
- Pinned snippets that survive expiry and pruning
- Per-entry TTL with automatic purge of stale items
- Searchable, keyboard-navigable history panel with regex support
- Private mode and sensitive-data masking (passwords, tokens, JWTs)
- Favorites/pins with quick re-paste
- Export/import of history as portable JSON
- CLI + local web UI, with a browser-extension adapter planned

## Requirements

- Node.js >= 18 (developed on Node 22)
- npm >= 9

## Install

```bash
git clone <repo-url> clipledger
cd clipledger
npm install
npm run build
```

This installs the npm workspace (`clipledger-core`, `clipledger-cli`, `clipledger-web`) and builds all packages.

## Quick start

Seed a demo database (8 sample entries):

```bash
npm run seed            # writes ~/.clipledger/demo.db
```

Run the web UI:

```bash
CLIPLEDGER_DB=~/.clipledger/demo.db npm run -w clipledger-web start
# then open http://127.0.0.1:4173
```

Or use the CLI directly:

```bash
node packages/clipledger-cli/dist/cli.js add "hello world" --source terminal --title zsh
node packages/clipledger-cli/dist/cli.js list
```

## CLI

The `clipledger` binary is available after `npm install` (workspace bin). Set `CLIPLEDGER_DB` or pass `--db PATH` (default `~/.clipledger/history.db`).

```bash
clipledger add <content> [--type text|html|image|path] [--source APP] [--title T] [--url U] [--ttl MS] [--pin] [--no-dedupe]
clipledger list [--pinned|--unpinned] [--expired|--fresh] [--source APP] [--limit N] [--offset N] [--json]
clipledger search <pattern> [--pinned|--unpinned] [--source APP] [--limit N] [--json]
clipledger pin <id> | clipledger unpin <id>
clipledger expire [--purge] | clipledger expire <id> --ttl MS | clipledger expire <id> --clear
clipledger export [--file PATH]
clipledger import <file> [--no-dedupe]
clipledger delete <id>
clipledger private [on|off]
clipledger version
clipledger help
```

Examples:

```bash
clipledger add "sk-live-abc123" --source terminal --title auth --ttl 86400000
clipledger search "sk-live" --json
clipledger expire --purge
clipledger export --file history.json
clipledger import history.json
```

## Web UI

```bash
npm run -w clipledger-web start
```

Environment variables:

- `PORT` — port to listen on (default `4173`)
- `HOST` — host to bind (default `127.0.0.1`)
- `CLIPLEDGER_DB` — SQLite path (default `:memory:`; use a file path to persist)

The UI provides a searchable history panel (regex, `/` to focus), pin toggles, expiry badges, provenance display (app, window title, URL link), re-paste button, delete, private-mode toggle (masks sensitive content) and purge-expired.

### HTTP API

- `GET /api/entries?q=<regex>&pinned=true|false&expired=true|false&source=<app>&limit=N&offset=N`
- `POST /api/entries` — body `{ content, type?, source?, windowTitle?, url?, ttlMs?, pinned? }`
- `POST /api/entries/:id/pin` — body `{ pinned?: boolean }`
- `DELETE /api/entries/:id`
- `POST /api/purge`
- `GET /api/private` / `POST /api/private` — body `{ enabled: boolean }`

## Library usage (clipledger-core)

```ts
import { createCore } from 'clipledger-core';

const core = createCore('./history.db'); // or ':memory:'

const entry = core.addEntry({
  content: 'hello world',
  type: 'text',
  source: 'terminal',
  windowTitle: 'zsh',
  url: null,
}, { ttlMs: 60_000, pinned: false });

core.list({ pinned: true, limit: 20 });
core.search('hello', { limit: 10 });
core.pinEntry(entry.id, true);
core.setExpiry(entry.id, Date.now() + 60_000);
core.purgeExpired();
core.setPrivateMode(true);          // masks sensitive content in all reads
const payload = core.exportAll();   // portable JSON
core.importAll(payload);            // dedupe-on-import
core.close();
```

Core API: `addEntry`, `list`, `search`, `getEntry`, `deleteEntry`, `pinEntry`, `setExpiry`, `isExpired`, `purgeExpired`, `exportAll`, `importAll`, `setPrivateMode`, `isPrivateMode`, `close`.

## Tests

```bash
npm test            # run all tests (core + cli + web)
npm run typecheck   # typecheck all packages
```

## Becoming a plugin

ClipLedger is designed to be wrapped as a **Manifest V3 browser extension** (or a desktop tray app):

- **Popup** (`popup.html` + `popup.js`) — a small searchable list calling `clipledger-core` (bundled via esbuild/rollup) or the local web UI's HTTP API.
- **Content script** — captures `navigator.clipboard` / `document.title` / `location.href` and posts entries to the core (or to the local server).
- **Background service worker** — owns the SQLite/JSON store and handles pin/expire/purge.

Because the core is framework-agnostic TypeScript with no DOM dependencies, the same package can be bundled into the extension without changes.

## Development

```bash
npm install
npm run build       # build all packages
npm test            # run all tests (core + cli + web)
npm run typecheck   # typecheck all packages
npm run seed        # seed demo database
```

## Project layout

```
packages/
  clipledger-core/   # framework-agnostic core (SQLite store, masking, export/import)
  clipledger-cli/    # CLI adapter (bin: clipledger)
  clipledger-web/    # local web UI + JSON API (bin: clipledger-web)
scripts/
  seed-demo.mjs      # demo seed script
```

## License

MIT
