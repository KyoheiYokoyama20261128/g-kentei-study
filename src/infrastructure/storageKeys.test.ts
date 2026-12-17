import { describe, expect, it } from 'vitest';
import { STORAGE_PREFIX, storageKeys } from './storageKeys';

describe('storageKeys', () => {
  it('すべての名前が g-kentei-study: で始まる（mochimono-check と混ざらない。design.md 3.6）', () => {
    expect(STORAGE_PREFIX).toBe('g-kentei-study:');
    for (const [name, key] of Object.entries(storageKeys)) {
      expect(key.startsWith(STORAGE_PREFIX), name).toBe(true);
      expect(key.length, name).toBeGreaterThan(STORAGE_PREFIX.length);
    }
  });

  it('名前が重ならない', () => {
    const keys = Object.values(storageKeys);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('mochimono-check の接頭辞を使っていない', () => {
    for (const key of Object.values(storageKeys)) {
      expect(key.startsWith('mochimono-check')).toBe(false);
    }
  });
});
