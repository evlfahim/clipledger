# ClipLedger

> An offline-first clipboard history tool that records not just what you copied but where it came from, with pinned snippets and automatic expiry so your clipboard stays clean and trustworthy.

Task: ClipLedger: offline clipboard history with pinned snippets, expiry and provenance; better than clipboard managers by showing where each item came from and later a browser extension #productivity #web _(idea from Jarvis)_

## Why it is better than what exists
- Gnome Clipboard History / Ringboard (no provenance, no expiry)
- SyncClipboard (sync-heavy, weak provenance and lifecycle control)
- TieZ Clipboard (tags but no source tracking or expiry)
- Windows 11 Clipboard History for Linux (no provenance or expiry)

## Features
- Local-first SQLite/JSON store of clipboard entries (text, HTML, images, file paths)
- Provenance capture: source app/window title, URL, timestamp, and copy context per entry
- Pinned snippets that survive expiry and history pruning
- Per-entry expiry (TTL) with automatic purge of stale items
- Searchable, keyboard-navigable history panel with regex support
- Private mode and sensitive-data masking (passwords, tokens)
- Favorites/pins with quick re-paste via hotkey
- Export/import of history as portable JSON
- CLI + local web UI, with a browser-extension adapter planned

## Stack
TypeScript + Node.js (core library), local web UI (plain HTML/CSS/JS or minimal Vite), SQLite via better-sqlite3; no paid services, fully offline

## Becoming a plugin
Core logic lives in a framework-agnostic TypeScript package (clipledger-core) with a clean API (addEntry, list, pin, expire, search, export); the web UI and CLI are thin adapters, so it can be wrapped as a browser extension (Manifest V3 content script + popup) or a desktop tray app by reusing the same core.

## Steps
- [x] 1. Scaffold npm workspace: clipledger-core (TS), clipledger-cli, clipledger-web; add vitest and a failing smoke test
- [x] 2. Implement core data model (Entry: id, content, type, source, url, timestamp, pinned, expiresAt) and SQLite persistence with tests
- [x] 3. Implement capture/ingest API: addEntry with provenance (source app, window title, URL) and dedupe logic
- [x] 4. Implement pin/unpin and expiry logic (TTL per entry, purge command) with tests
- [x] 5. Implement search (case-insensitive regex) and list/filter (pinned, expired, by source) with tests
- [x] 6. Implement private mode and sensitive-content masking (regex for tokens/passwords) with tests
- [x] 7. Build CLI: clipledger add/list/search/pin/expire/export commands, verified with a sample entry
- [x] 8. Build local web UI: searchable history panel, pin toggle, expiry badges, provenance display, re-paste button
- [x] 9. Add export/import (JSON) and a demo seed script; verify round-trip
- [x] 10. Write README: how to install, run CLI and web UI, how to use as a library, and how to wrap as a browser extension (Manifest V3 popup + content script calling clipledger-core)
- [ ] 11. Persist privateMode in the SQLite store (e.g. a settings table) so CLI invocations share it
- [ ] 12. Make web server default port 4173 in startWebServer() and align CLI list --json shape with the web API
- [ ] 13. Return 400 with clean messages for invalid regex/JSON/negative ttlMs and validate list --limit
- [ ] 14. Error cleanly on expire with missing id and handle EADDRINUSE with a readable message
