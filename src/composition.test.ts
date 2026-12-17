import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createServices } from './composition';
import { FakeBroadcastBus } from './testing/FakeBroadcastBus';
import { FixedClock, SequentialIdGenerator } from './testing/fakes';
import { fictionalTextbookPages } from './testing/fictionalTextbook';
import { InMemorySettingsStore } from './testing/InMemorySettingsStore';
import { testCriteria } from './testing/quizSessions';
import { SeededRandom } from './testing/SeededRandom';

describe('createServices', () => {
  it('取り込み・演習・学習記録が1つの IndexedDB を共有し、閉じて開き直しても続きから再開できる', async () => {
    const indexedDB = new IDBFactory();
    const bus = new FakeBroadcastBus();
    const open = () =>
      createServices({
        indexedDB,
        broadcastChannel: bus.create,
        settings: new InMemorySettingsStore(),
        clock: new FixedClock(new Date('2026-12-17T03:00:00.000Z')),
        ids: new SequentialIdGenerator(),
        random: new SeededRandom(3),
        // どのファイルも架空の教材（GK04）として読む
        pdfReader: { readPages: async () => fictionalTextbookPages({ subject: 'GK04' }) },
      });

    const services = open();
    const draft = await services.textbookImport.read({ name: 'fictional.pdf', data: new ArrayBuffer(0) });
    await services.textbookImport.save([draft]);

    const session = await services.quiz.start(testCriteria({ limit: 3 }));
    await services.quiz.answer(session.id, 'a', 5000);
    await services.quiz.next(session.id);
    expect((await services.learning.overview()).total).toMatchObject({ questionCount: 150, answeredCount: 1 });

    const reopened = open();
    const resumed = await reopened.quiz.activeSession();
    expect(resumed?.id).toBe(session.id);
    expect(resumed?.currentId()).toBe('GK04-0002');
    expect((await reopened.learning.overview()).total.answeredCount).toBe(1);
    expect(new Set(bus.names)).toEqual(new Set(['g-kentei-study:changes']));

    // 模試も同じ DB に置き、演習とは混ざらない（ID は最初のサービスの続きの番号にする）
    const exam = await services.mockExam.start({ questionCount: 3, timeLimitMs: 60_000 });
    await services.mockExam.select(exam.id, 'a');
    expect((await open().mockExam.current())?.selections[0]).toBe('a');
    expect((await open().quiz.activeSession())?.id).toBe(session.id);
  });
});
