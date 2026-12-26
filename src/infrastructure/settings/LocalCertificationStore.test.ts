import { describe, expect, it, vi } from 'vitest';
import { LocalCertificationStore } from './LocalCertificationStore';

function storageWith(value: string | null) {
  const items = new Map<string, string>(value === null ? [] : [['g-kentei-study:certification:v1', value]]);
  return { items, getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, v: string) => void items.set(key, v) };
}

describe('LocalCertificationStore（PR 35）', () => {
  it('選んだ資格を自分のキーに覚える', () => {
    const storage = storageWith(null);
    const store = new LocalCertificationStore(storage);
    expect(store.get()).toBe('g-kentei');
    store.set('sg');
    expect([...storage.items]).toEqual([['g-kentei-study:certification:v1', 'sg']]);
    expect(new LocalCertificationStore(storage).get()).toBe('sg');
  });

  it('知らない値・使えない localStorage では G検定。保存できなくても例外にしない', () => {
    expect(new LocalCertificationStore(storageWith('fe')).get()).toBe('g-kentei');
    expect(new LocalCertificationStore(null).get()).toBe('g-kentei');
    const logger = { warn: vi.fn() };
    const broken = () => {
      throw new DOMException('使えない', 'SecurityError');
    };
    const store = new LocalCertificationStore({ getItem: broken, setItem: broken }, logger);
    expect(store.get()).toBe('g-kentei');
    expect(() => store.set('sg')).not.toThrow();
    expect(logger.warn).toHaveBeenCalledTimes(2);
  });
});
