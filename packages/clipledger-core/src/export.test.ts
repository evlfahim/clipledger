import { describe, it, expect } from 'vitest';
import { createCore } from './index.js';

describe('export/import', () => {
  it('round-trips entries through export and import', () => {
    const a = createCore();
    a.addEntry({ content: 'one', source: 'editor', url: 'https://x' });
    a.addEntry({ content: 'two', pinned: true });
    const payload = a.exportAll();
    expect(payload.version).toBe(1);
    expect(payload.entries).toHaveLength(2);

    const b = createCore();
    const res = b.importAll(payload);
    expect(res.imported).toBe(2);
    expect(res.skipped).toBe(0);
    const list = b.list({ limit: 10 });
    expect(list.map(e => e.content).sort()).toEqual(['one', 'two']);
    a.close(); b.close();
  });

  it('dedupes on import by default', () => {
    const a = createCore();
    a.addEntry({ content: 'dup' });
    const payload = a.exportAll();
    const res = a.importAll(payload);
    expect(res.imported).toBe(0);
    expect(res.skipped).toBe(1);
    a.close();
  });

  it('accepts a bare array payload', () => {
    const core = createCore();
    const res = core.importAll([{ id: 'x', content: 'bare', type: 'text', source: null, windowTitle: null, url: null, timestamp: 1, pinned: false, expiresAt: null }]);
    expect(res.imported).toBe(1);
    expect(core.getEntry('x')?.content).toBe('bare');
    core.close();
  });

  it('rejects invalid payloads', () => {
    const core = createCore();
    expect(() => core.importAll({} as never)).toThrow();
    core.close();
  });
});
