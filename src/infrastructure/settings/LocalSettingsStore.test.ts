import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../application/settings/SettingsStore';
import { LocalDate } from '../../domain/shared/LocalDate';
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
  it('保存が無ければ既定値（シャッフルあり・標準の文字・試験日なし・前回の条件なし）', () => {
    const { store, logger } = storeWith(undefined);
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({ shuffleChoices: true, fontSize: 'standard', examDate: null, lastCriteria: null, lastBackupAt: null });
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('変えると自分のキーに設計どおりの形で保存し、開き直しても同じ', () => {
    const { store, storage } = storeWith(undefined);
    store.update({ shuffleChoices: false, lastCriteria: criteria });
    store.update({ fontSize: 'xlarge', examDate: LocalDate.of(2027, 3, 1) });
    expect([...storage.items.keys()]).toEqual(['g-kentei-study:settings:v1']);
    expect(JSON.parse(storage.items.get(storageKeys.settings)!)).toEqual({
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      shuffleChoices: false,
      fontSize: 'xlarge',
      examDate: '2027-03-01',
      lastCriteria: { subjects: ['GK02'], difficulties: [], status: 'unanswered', order: 'sequential', limit: 10, categories: [], source: 'all' },
      lastBackupAt: null,
      updatedAt: '2026-12-17T03:00:00.000Z',
    });
    const reopened = new LocalSettingsStore(storage, clock);
    expect(reopened.get()).toEqual({ shuffleChoices: false, fontSize: 'xlarge', examDate: LocalDate.of(2027, 3, 1), lastCriteria: criteria, lastBackupAt: null });

    store.update({ examDate: null });
    expect(JSON.parse(storage.items.get(storageKeys.settings)!)).toMatchObject({ examDate: null });
    expect(new LocalSettingsStore(storage, clock).get().examDate).toBeNull();
  });

  it('最後にバックアップを書き出した日時を保存し、開き直しても同じ', () => {
    const { store, storage } = storeWith(undefined);
    store.update({ lastBackupAt: new Date('2026-12-17T12:05:00.000Z') });
    expect(JSON.parse(storage.items.get(storageKeys.settings)!)).toMatchObject({ lastBackupAt: '2026-12-17T12:05:00.000Z' });
    expect(new LocalSettingsStore(storage, clock).get().lastBackupAt).toEqual(new Date('2026-12-17T12:05:00.000Z'));
  });

  it('試験日の無い前の版の設定（PR 11 まで）は、警告なしで試験日なしとして読む', () => {
    const { store, logger } = storeWith({ schemaVersion: 1, shuffleChoices: false, fontSize: 'large', lastCriteria: null, updatedAt: '2026-12-16T00:00:00.000Z' });
    expect(store.get()).toEqual({ shuffleChoices: false, fontSize: 'large', examDate: null, lastCriteria: null, lastBackupAt: null });
    expect(logger.warn).not.toHaveBeenCalled();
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
      examDate: '2027-02-30',
      lastCriteria: { subjects: ['GK09'], difficulties: [], status: 'all', order: 'sequential', limit: null },
      lastBackupAt: 'きのう',
    });
    expect(store.get()).toEqual({ shuffleChoices: true, fontSize: 'large', examDate: null, lastCriteria: null, lastBackupAt: null });
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(String(logger.warn.mock.calls[0]![0])).toContain('shuffleChoices・examDate・lastCriteria・lastBackupAt');
  });

  it.each([['2027/03/01'], [20270301], ['2027-3-1']])('試験日が %s なら試験日なしにする', (examDate) => {
    const { store, logger } = storeWith({ schemaVersion: 1, shuffleChoices: false, fontSize: 'large', examDate, lastCriteria: null });
    expect(store.get()).toEqual({ shuffleChoices: false, fontSize: 'large', examDate: null, lastCriteria: null, lastBackupAt: null });
    expect(logger.warn).toHaveBeenCalledTimes(1);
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
