import { describe, it, expect } from 'vitest';
import { createCore } from 'clipledger-core';

describe('clipledger-cli smoke test', () => {
  it('imports clipledger-core', () => {
    expect(createCore().version).toBeTruthy();
  });
});
