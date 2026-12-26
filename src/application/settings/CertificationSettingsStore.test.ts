import { describe, expect, it, vi } from 'vitest';
import { LocalDate } from '../../domain/shared/LocalDate';
import { InMemorySettingsStore } from '../../testing/InMemorySettingsStore';
import { testCriteria } from '../../testing/quizSessions';
import { CertificationSettingsStore } from './CertificationSettingsStore';

function setup() {
  const shared = new InMemorySettingsStore({ shuffleChoices: false, fontSize: 'large', examDate: LocalDate.of(2027, 3, 1) });
  const own = new InMemorySettingsStore();
  return { shared, own, store: new CertificationSettingsStore(shared, own) };
}

describe('CertificationSettingsStore（PR 35）', () => {
  it('シャッフル・文字の大きさは共通、試験日・前回の条件・バックアップの日時は資格ごと', () => {
    const { shared, own, store } = setup();
    expect(store.get()).toEqual({ shuffleChoices: false, fontSize: 'large', examDate: null, lastCriteria: null, lastBackupAt: null });
    const lastCriteria = testCriteria({ subjects: ['SG01'], limit: 10 });
    const lastBackupAt = new Date('2026-12-26T00:00:00.000Z');
    store.update({ fontSize: 'standard', examDate: LocalDate.of(2027, 5, 1), lastCriteria, lastBackupAt });
    expect(store.get()).toEqual({ shuffleChoices: false, fontSize: 'standard', examDate: LocalDate.of(2027, 5, 1), lastCriteria, lastBackupAt });
    // G検定の設定は、文字の大きさだけが変わる
    expect(shared.get()).toMatchObject({ fontSize: 'standard', examDate: LocalDate.of(2027, 3, 1), lastCriteria: null, lastBackupAt: null });
    expect(own.get().examDate).toEqual(LocalDate.of(2027, 5, 1));
  });

  it('変わるまで同じオブジェクトを返し、どちらが変わっても知らせる', () => {
    const { shared, store } = setup();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const before = store.get();
    expect(store.get()).toBe(before);
    shared.update({ shuffleChoices: true });
    expect(store.get().shuffleChoices).toBe(true);
    store.update({ examDate: LocalDate.of(2027, 5, 1) });
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    store.update({ examDate: null, fontSize: 'xlarge' });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
