import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { AnswerMark } from '../../domain/learning/AnswerMark';
import { Bookmark } from '../../domain/learning/Bookmark';
import { NewerDataVersionError } from '../../domain/shared/errors';
import { answerTo } from '../../testing/answers';
import { FakeBroadcastBus } from '../../testing/FakeBroadcastBus';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { describeLearningRecordRepositoryContract } from '../../testing/learningRecordRepositoryContract';
import { answerToRecord } from '../serialization/AnswerMapper';
import { answerMarkToRecord } from '../serialization/AnswerMarkMapper';
import { bookmarkToRecord } from '../serialization/BookmarkMapper';
import { BroadcastChangeChannel } from './changeChannel';
import { DB_NAME, DB_VERSION, openAppDatabase, STORES } from './database';
import { requestResult } from './idb';
import { IndexedDbLearningRecordRepository } from './IndexedDbLearningRecordRepository';

const question = fictionalQuestionModel('GK03', 7);

describeLearningRecordRepositoryContract(
  'IndexedDbLearningRecordRepository',
  () => new IndexedDbLearningRecordRepository(openAppDatabase(new IDBFactory()), { logger: { warn: vi.fn() } }),
);

async function openNewerVersion(factory: IDBFactory): Promise<void> {
  await new Promise<void>((resolve) => {
    const request = factory.open(DB_NAME, DB_VERSION + 1);
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
  });
}

describe('IndexedDbLearningRecordRepository', () => {
  it('足した回答は、開き直しても（次に起動しても）読める。レコードは設計どおりの形', async () => {
    const factory = new IDBFactory();
    const db = openAppDatabase(factory);
    const answer = answerTo(question, { at: '2026-12-17T03:00:00.000Z', id: 'answer-uuid', sessionId: 'session-uuid' });
    await new IndexedDbLearningRecordRepository(db).addAnswer(answer);
    const records = await db.run([STORES.answers], 'readonly', (tx) => requestResult(tx.objectStore(STORES.answers).getAll()));
    expect(records).toEqual([answerToRecord(answer)]);
    const reopened = new IndexedDbLearningRecordRepository(openAppDatabase(factory));
    expect((await reopened.findAnswers()).map((a) => a.toSnapshot())).toEqual([answer.toSnapshot()]);
  });

  it('ブックマークは開き直しても読める。レコードは設計どおりの形', async () => {
    const factory = new IDBFactory();
    const db = openAppDatabase(factory);
    const bookmark = Bookmark.create(question.id, true, new Date('2026-12-17T03:00:00.000Z'));
    await new IndexedDbLearningRecordRepository(db).saveBookmark(bookmark);
    const records = await db.run([STORES.bookmarks], 'readonly', (tx) => requestResult(tx.objectStore(STORES.bookmarks).getAll()));
    expect(records).toEqual([bookmarkToRecord(bookmark)]);
    const reopened = new IndexedDbLearningRecordRepository(openAppDatabase(factory));
    expect((await reopened.findBookmarks()).map((b) => b.toSnapshot())).toEqual([bookmark.toSnapshot()]);
  });

  it('「自信なし」の印は開き直しても読める。レコードは設計どおりの形。壊れた印は読み飛ばして数える', async () => {
    const factory = new IDBFactory();
    const db = openAppDatabase(factory);
    const mark = AnswerMark.create({ answerId: 'answer-uuid', questionId: question.id, unsure: true, now: new Date('2026-12-17T03:00:00.000Z') });
    await new IndexedDbLearningRecordRepository(db).saveAnswerMark(mark);
    const records = await db.run([STORES.answerMarks], 'readonly', (tx) => requestResult(tx.objectStore(STORES.answerMarks).getAll()));
    expect(records).toEqual([answerMarkToRecord(mark)]);
    await db.run([STORES.answerMarks], 'readwrite', async (tx) => {
      tx.objectStore(STORES.answerMarks).put({ answerId: 'broken', questionId: 'GK03-0009', unsure: 'yes', updatedAt: '2026-12-17T03:00:00.000Z' });
    });
    const logger = { warn: vi.fn() };
    const reopened = new IndexedDbLearningRecordRepository(openAppDatabase(factory), { logger });
    expect((await reopened.findAnswerMarks()).map((m) => m.toSnapshot())).toEqual([mark.toSnapshot()]);
    expect(await reopened.takeSkippedCount()).toBe(1);
    expect(JSON.stringify(logger.warn.mock.calls)).toContain('GK03-0009');
  });

  it('壊れたブックマークのレコードも読み飛ばして数え、ID だけをログに出す', async () => {
    const db = openAppDatabase(new IDBFactory());
    const logger = { warn: vi.fn() };
    const good = Bookmark.create(question.id, true, new Date('2026-12-17T03:00:00.000Z'));
    await db.run([STORES.bookmarks], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORES.bookmarks);
      store.put(bookmarkToRecord(good));
      store.put({ questionId: 'GK03-0009', bookmarked: 'yes', updatedAt: '2026-12-17T03:00:00.000Z' });
      store.put({ questionId: '架空の壊れた中身', bookmarked: true });
    });
    const repo = new IndexedDbLearningRecordRepository(db, { logger });
    expect((await repo.findBookmarks()).map((b) => b.questionId)).toEqual([question.id]);
    expect(await repo.takeSkippedCount()).toBe(2);
    const logged = JSON.stringify(logger.warn.mock.calls);
    expect(logged).toContain('GK03-0009');
    expect(logged).not.toContain('架空');
  });

  it('壊れたレコードは読み飛ばし、ID だけをログに出して、数を1回だけ報告する', async () => {
    const db = openAppDatabase(new IDBFactory());
    const logger = { warn: vi.fn() };
    const good = answerTo(question, { at: '2026-12-17T03:00:00.000Z', id: 'good' });
    await db.run([STORES.answers], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORES.answers);
      store.put(answerToRecord(good));
      store.put({ ...answerToRecord(good), id: 'broken-1', chosenKey: 'z' });
      store.put({ id: '架空の壊れた中身が入った長い ID', questionId: 1 });
    });
    const repo = new IndexedDbLearningRecordRepository(db, { logger });
    expect(await repo.takeSkippedCount()).toBe(0); // まだ読んでいない
    expect((await repo.findAnswers()).map((a) => a.id)).toEqual(['good']);
    expect(await repo.takeSkippedCount()).toBe(2);
    expect(await repo.takeSkippedCount()).toBe(0);
    await repo.addAnswer(answerTo(question, { at: '2026-12-17T04:00:00.000Z', id: 'later' }));
    await repo.findAnswers(); // 読み直しても、同じ起動の間はもう報告しない
    expect(await repo.takeSkippedCount()).toBe(0);
    const logged = JSON.stringify(logger.warn.mock.calls);
    expect(logged).toContain('broken-1');
    expect(logged).toContain('（ID 不明）');
    expect(logged).not.toContain('架空');
  });

  it('ほかのタブの回答を知らせ合い、知らされた側は読み直す', async () => {
    const factory = new IDBFactory();
    const bus = new FakeBroadcastBus();
    const tabA = new IndexedDbLearningRecordRepository(openAppDatabase(factory), { channel: new BroadcastChangeChannel(bus.create) });
    const tabB = new IndexedDbLearningRecordRepository(openAppDatabase(factory), { channel: new BroadcastChangeChannel(bus.create) });
    const onB = vi.fn();
    tabB.subscribe(onB);
    expect(await tabB.findAnswers()).toEqual([]); // メモリに持つ
    await tabA.addAnswer(answerTo(question, { at: '2026-12-17T03:00:00.000Z', id: 'from-a' }));
    expect(onB).toHaveBeenCalledTimes(1);
    expect((await tabB.findAnswers()).map((a) => a.id)).toEqual(['from-a']);
  });

  it('replaceAll は開き直しても置き換えた内容で、ほかのタブにも知らせる', async () => {
    const factory = new IDBFactory();
    const bus = new FakeBroadcastBus();
    const tabA = new IndexedDbLearningRecordRepository(openAppDatabase(factory), { channel: new BroadcastChangeChannel(bus.create) });
    const tabB = new IndexedDbLearningRecordRepository(openAppDatabase(factory), { channel: new BroadcastChangeChannel(bus.create) });
    await tabA.addAnswer(answerTo(question, { at: '2026-12-17T03:00:00.000Z', id: 'old' }));
    const onB = vi.fn();
    tabB.subscribe(onB);
    const bookmark = Bookmark.create(question.id, true, new Date('2026-12-16T03:00:00.000Z'));
    await tabA.replaceAll({ answers: [answerTo(question, { at: '2026-12-16T03:00:00.000Z', id: 'restored' })], bookmarks: [bookmark], answerMarks: [] });
    expect(onB).toHaveBeenCalledTimes(1);
    expect((await tabB.findAnswers()).map((a) => a.id)).toEqual(['restored']);
    const reopened = new IndexedDbLearningRecordRepository(openAppDatabase(factory));
    expect((await reopened.findAnswers()).map((a) => a.id)).toEqual(['restored']);
    expect((await reopened.findBookmarks()).map((b) => b.toSnapshot())).toEqual([bookmark.toSnapshot()]);
  });

  it('replaceAll の途中で失敗したら、消した分も戻って元のまま', async () => {
    const db = openAppDatabase(new IDBFactory());
    const repo = new IndexedDbLearningRecordRepository(db);
    await repo.addAnswer(answerTo(question, { at: '2026-12-17T03:00:00.000Z', id: 'kept' }));
    await repo.saveBookmark(Bookmark.create(question.id, true, new Date('2026-12-17T03:00:00.000Z')));
    // キー（問題 ID）の無いブックマークは保存できない（put が失敗してトランザクションが中止される）
    const broken = { questionId: undefined, bookmarked: true, updatedAt: new Date('2026-12-17T03:00:00.000Z') } as unknown as Bookmark;
    await expect(repo.replaceAll({ answers: [], bookmarks: [broken], answerMarks: [] })).rejects.toThrow();
    const reopened = new IndexedDbLearningRecordRepository(db);
    expect((await reopened.findAnswers()).map((a) => a.id)).toEqual(['kept']);
    expect(await reopened.findBookmarks()).toHaveLength(1);
  });

  it('アプリより新しい版のデータなら NewerDataVersionError。ほかのタブが新しい版で開いた後はメモリの回答も返さない', async () => {
    const factory = new IDBFactory();
    const repo = new IndexedDbLearningRecordRepository(openAppDatabase(factory));
    await repo.addAnswer(answerTo(question, { at: '2026-12-17T03:00:00.000Z' }));
    expect(await repo.findAnswers()).toHaveLength(1);
    await openNewerVersion(factory);
    await expect(repo.findAnswers()).rejects.toBeInstanceOf(NewerDataVersionError);
    const fresh = new IndexedDbLearningRecordRepository(openAppDatabase(factory));
    await expect(fresh.addAnswer(answerTo(question, { at: '2026-12-17T04:00:00.000Z' }))).rejects.toBeInstanceOf(NewerDataVersionError);
  });
});
