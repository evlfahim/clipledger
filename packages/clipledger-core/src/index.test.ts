import { describe, it, expect } from 'vitest';
import { createCore, VERSION } from './index.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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

describe('private mode persistence', () => {
  it('persists private mode across core instances (CLI invocations)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'clipledger-core-'));
    const db = join(dir, 'test.db');
    const c1 = createCore(db);
    c1.setPrivateMode(true);
    c1.close();
    const c2 = createCore(db);
    expect(c2.isPrivateMode()).toBe(true);
    c2.close();
    rmSync(dir, { recursive: true, force: true });
  });
});
