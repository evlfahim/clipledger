export const WEB_VERSION = '0.1.0';

export function renderShell(): string {
  return '<!doctype html><html><head><title>ClipLedger</title></head><body><main id="app"></main></body></html>';
}

export { createWebServer, startWebServer } from './server.js';
export type { WebServerOptions } from './server.js';
