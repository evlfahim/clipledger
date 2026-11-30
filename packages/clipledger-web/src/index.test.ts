import { describe, it, expect } from 'vitest';
import { renderShell, WEB_VERSION } from './index.js';

describe('clipledger-web smoke test', () => {
  it('renders a shell', () => {
    expect(renderShell()).toContain('ClipLedger');
    expect(WEB_VERSION).toBe('0.1.0');
  });
});
