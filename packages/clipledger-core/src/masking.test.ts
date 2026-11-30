import { describe, it, expect } from 'vitest';
import { maskSensitive, isSensitive } from './masking.js';
import { createCore } from './index.js';

describe('maskSensitive', () => {
  it('masks assignment-style secrets', () => {
    expect(maskSensitive('password=hunter2')).toBe('password=••••••••');
    expect(maskSensitive('token: abc123def456ghi789jkl012mno345')).toContain('token:');
    expect(maskSensitive('api_key="supersecretvalue123"')).not.toContain('supersecretvalue123');
  });
  it('masks JWTs', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJVadQssw5c';
    expect(maskSensitive(`auth ${jwt} done`)).not.toContain(jwt);
  });
  it('masks long tokens but leaves short text alone', () => {
    expect(maskSensitive('the quick brown fox')).toBe('the quick brown fox');
    expect(maskSensitive('key abc123def456ghi789jkl012mno345pqr678')).not.toContain('abc123def456ghi789jkl012mno345pqr678');
  });
  it('isSensitive detects changes', () => {
    expect(isSensitive('password=hunter2')).toBe(true);
    expect(isSensitive('hello world')).toBe(false);
  });
});

describe('private mode', () => {
  it('masks content in list/getEntry/search when enabled', () => {
    const core = createCore();
    core.addEntry({ content: 'password=hunter2', source: 'app' });
    core.addEntry({ content: 'just a normal note' });
    core.setPrivateMode(true);
    expect(core.isPrivateMode()).toBe(true);
    const list = core.list();
    const secret = list.find(e => e.source === 'app')!;
    expect(secret.content).not.toContain('hunter2');
    expect(core.getEntry(secret.id)!.content).not.toContain('hunter2');
    expect(core.search('password')[0].content).not.toContain('hunter2');
    core.setPrivateMode(false);
    expect(core.list().find(e => e.source === 'app')!.content).toContain('hunter2');
    core.close();
  });
});
