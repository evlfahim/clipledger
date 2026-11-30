import { describe, it, expect } from 'vitest';
import { createCore, VERSION } from './index.js';

describe('clipledger-core smoke test', () => {
  it('exposes a version', () => {
    expect(VERSION).toBe('0.1.0');
    expect(createCore().version).toBe(VERSION);
  });

  it('exposes an addEntry API (not yet implemented)', () => {
    expect(typeof (createCore() as any).addEntry).toBe('function');
  });
});
