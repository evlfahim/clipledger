# Changelog

All notable changes to this project are documented here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.0] - 2026-11-30

Initial release.

### Added
- Local-first SQLite store of clipboard entries (text, HTML, images, file paths)
- Provenance capture: source app, window title, URL, timestamp, copy context
- Pinned snippets that survive expiry and pruning
- Per-entry TTL with automatic purge of stale items
- Searchable, keyboard-navigable history panel with regex support
- Private mode and sensitive-data masking (passwords, tokens, JWTs)
- Favorites/pins with quick re-paste
- Export/import of history as portable JSON
- CLI (`clipledger`) with add/list/search/pin/expire/export/import/delete/private commands
- Local web UI (`clipledger-web`) with searchable panel, pin toggles, expiry badges, provenance display and re-paste
- Demo seed script and JSON round-trip verification
