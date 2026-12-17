import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../application/settings/SettingsStore';
import { FixedClock } from '../../testing/fakes';
import { testCriteria } from '../../testing/quizSessions';
import { storageKeys } from '../storageKeys';
import { LocalSettingsStore, SETTINGS_SCHEMA_VERSION } from './LocalSettingsStore';

class MemoryStorage {
  readonly items = new Map<string, string>();
  failWrites = false;
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.failWrites) throw new DOMException('いっぱい', 'QuotaExceededError');
    this.items.set(key, value);
  }
}

const clock = new FixedClock(new Date('2026-12-17T03:00:00.000Z'));
const quiet = () => ({ warn: vi.fn() });
const criteria = testCriteria({ subjects: ['GK02'], status: 'unanswered', limit: 10 });

function storeWith(value: unknown, logger = quiet()) {
  const storage = new MemoryStorage();
  if (value !== undefined) storage.items.set(storageKeys.settings, typeof value === 'string' ? value : JSON.stringify(value));
  return { storage, logger, store: new LocalSettingsStore(storage, clock, { logger }) };
}

describe('LocalSettingsStore', () => {
  it('保存が無ければ既定値（シャッフルあり・標準の文字・前回の条件なし）', () => {
    const { store, logger } = storeWith(undefined);
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({ shuffleChoices: true, fontSize: 'standard', lastCriteria: null });
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('変えると自分のキーに設計どおりの形で保存し、開き直しても同じ', () => {
    const { store, storage } = storeWith(undefined);
    store.update({ shuffleChoices: false, lastCriteria: criteria });
    store.update({ fontSize: 'xlarge' });
    expect([...storage.items.keys()]).toEqual(['g-kentei-study:settings:v1']);
    expect(JSON.parse(storage.items.get(storageKeys.settings)!)).toEqual({
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      shuffleChoices: false,
      fontSize: 'xlarge',
      lastCriteria: { subjects: ['GK02'], difficulties: [], status: 'unanswered', order: 'sequential', limit: 10 },
      updatedAt: '2026-12-17T03:00:00.000Z',
    });
    const reopened = new LocalSettingsStore(storage, clock);
    expect(reopened.get()).toEqual({ shuffleChoices: false, fontSize: 'xlarge', lastCriteria: criteria });
  });

  it('変わるまで同じオブジェクトを返し、変えたら知らせる', () => {
    const { store } = storeWith(undefined);
    const listener = vi.fn();
    const first = store.get();
    expect(store.get()).toBe(first);
    const unsubscribe = store.subscribe(listener);
    store.update({ fontSize: 'large' });
    expect(store.get()).not.toBe(first);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    store.update({ fontSize: 'standard' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('壊れた項目だけ既定値にし、ほかの項目は使う（警告だけ）', () => {
    const { store, logger } = storeWith({
      schemaVersion: 1,
      shuffleChoices: 'yes',
      fontSize: 'large',
      lastCriteria: { subjects: ['GK09'], difficulties: [], status: 'all', order: 'sequential', limit: null },
    });
    expect(store.get()).toEqual({ shuffleChoices: true, fontSize: 'large', lastCriteria: null });
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(String(logger.warn.mock.calls[0]![0])).toContain('shuffleChoices・lastCriteria');
  });

  it.each([['JSON でない', '{'], ['形が違う', [1, 2]], ['版が無い', { shuffleChoices: false }]])('%s なら既定値', (_, value) => {
    const { store, logger } = storeWith(value);
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
    expect(logger.warn).toHaveBeenCalled();
  });

  it('アプリより新しい形式なら既定値で動き、上書きしない', () => {
    const newer = JSON.stringify({ schemaVersion: SETTINGS_SCHEMA_VERSION + 1, shuffleChoices: false });
    const { store, storage } = storeWith(newer);
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
    store.update({ fontSize: 'large' });
    expect(store.get().fontSize).toBe('large');
    expect(storage.items.get(storageKeys.settings)).toBe(newer);
  });

  it('書けない・読めないときは警告だけで、この起動の間は選んだ値を使う', () => {
    const { store, storage, logger } = storeWith(undefined);
    storage.failWrites = true;
    store.update({ shuffleChoices: false });
    expect(store.get().shuffleChoices).toBe(false);
    expect(logger.warn).toHaveBeenCalledTimes(1);

    const unreadable = new LocalSettingsStore(
      {
        getItem: () => {
          throw new DOMException('使えません', 'SecurityError');
        },
        setItem: () => undefined,
      },
      clock,
      { logger: quiet() },
    );
    expect(unreadable.get()).toEqual(DEFAULT_SETTINGS);
    expect(new LocalSettingsStore(null, clock).get()).toEqual(DEFAULT_SETTINGS);
  });

  it('別のタブで変わったら（storage イベント）読み直して知らせる。ほかのキーは無視する', () => {
    const storage = new MemoryStorage();
    const events = new EventTarget();
    const store = new LocalSettingsStore(storage, clock, { events, logger: quiet() });
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    expect(store.get().fontSize).toBe('standard');

    new LocalSettingsStore(storage, clock).update({ fontSize: 'xlarge' });
    events.dispatchEvent(Object.assign(new Event('storage'), { key: 'mochimono-check:sound-enabled' }));
    expect(listener).not.toHaveBeenCalled();
    events.dispatchEvent(Object.assign(new Event('storage'), { key: storageKeys.settings }));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get().fontSize).toBe('xlarge');

    unsubscribe();
    events.dispatchEvent(Object.assign(new Event('storage'), { key: storageKeys.settings }));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
