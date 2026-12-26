import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createServices, createServicesByCertification } from './composition';
import { FakeBroadcastBus } from './testing/FakeBroadcastBus';
import { FixedClock, SequentialIdGenerator } from './testing/fakes';
import { fictionalPackText } from './testing/fictionalPack';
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

  it('資格ごとに DB と変更の通知を分け、記録が混ざらない（PR 35）', async () => {
    const indexedDB = new IDBFactory();
    const bus = new FakeBroadcastBus();
    const open = (certification: 'g-kentei' | 'sg') =>
      createServices({ certification, indexedDB, broadcastChannel: bus.create, settings: new InMemorySettingsStore(), pdfReader: { readPages: async () => fictionalTextbookPages({ subject: 'GK04' }) } });
    const sg = open('sg');
    const gk = open('g-kentei');
    await gk.textbookImport.save([await gk.textbookImport.read({ name: 'fictional.pdf', data: new ArrayBuffer(0) })]);
    await sg.textbookImport.save([], [await sg.textbookImport.readPack({ name: 'S1.gkq.json', text: fictionalPackText({ code: 'S1' }) })]);
    const session = await sg.quiz.start(testCriteria({ limit: 2 }));
    await sg.quiz.answer(session.id, 'a', 5000);
    expect((await sg.learning.overview()).total).toMatchObject({ questionCount: 6, answeredCount: 1 });
    expect((await gk.learning.overview()).total).toMatchObject({ questionCount: 150, answeredCount: 0 });
    expect(await gk.quiz.activeSession()).toBeNull();
    expect((await indexedDB.databases()).map((d) => d.name).sort()).toEqual(['g-kentei-study:main', 'g-kentei-study:sg']);
    expect(new Set(bus.names)).toEqual(new Set(['g-kentei-study:changes', 'g-kentei-study:sg:changes']));
  });
});

describe('createServicesByCertification（PR 35）', () => {
  it('資格ごとに1回だけ組み立て、切り替えを知らせる', () => {
    const services = createServicesByCertification({ indexedDB: new IDBFactory(), settings: new InMemorySettingsStore() });
    expect(services.initial).toBe('g-kentei');
    const gk = services.of('g-kentei');
    expect(services.of('g-kentei')).toBe(gk);
    expect(services.of('sg').certification).toBe('sg');
    const switched: string[] = [];
    services.onSwitch((c) => switched.push(c));
    gk.switchCertification('sg');
    expect(switched).toEqual(['sg']);
  });
});
