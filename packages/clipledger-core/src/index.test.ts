import { describe, it, expect } from 'vitest';
import { createCore, VERSION } from './index.js';

describe('clipledger-core', () => {
  it('exposes a version', () => {
    expect(VERSION).toBe('0.1.0');
    expect(createCore().version).toBe(VERSION);
  });

  it('addEntry/list/getEntry via core', () => {
    const core = createCore();
    const e = core.addEntry({ content: 'hi' });
    expect(core.list().length).toBe(1);
    expect(core.getEntry(e.id)?.content).toBe('hi');
    core.close();
  });
});
