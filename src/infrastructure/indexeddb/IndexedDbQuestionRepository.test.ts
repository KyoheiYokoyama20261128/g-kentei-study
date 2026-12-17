import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { NewerDataVersionError } from '../../domain/shared/errors';
import { FakeBroadcastBus } from '../../testing/FakeBroadcastBus';
import { describeQuestionRepositoryContract, fictionalBook } from '../../testing/questionRepositoryContract';
import { questionToRecord } from '../serialization/QuestionMapper';
import { BroadcastChangeChannel } from './changeChannel';
import { DB_NAME, DB_VERSION, openAppDatabase, STORES } from './database';
import { requestResult } from './idb';
import { IndexedDbQuestionRepository } from './IndexedDbQuestionRepository';

const quietLogger = () => ({ warn: vi.fn() });

describeQuestionRepositoryContract(
  'IndexedDbQuestionRepository',
  () => new IndexedDbQuestionRepository(openAppDatabase(new IDBFactory()), { logger: quietLogger() }),
);

describe('IndexedDbQuestionRepository', () => {
  it('保存した問題は、開き直しても（次に起動しても）読める', async () => {
    const factory = new IDBFactory();
    const book = fictionalBook('GK04', [1, 2]);
    await new IndexedDbQuestionRepository(openAppDatabase(factory)).saveTextbook(book.textbook, book.questions);
    const reopened = new IndexedDbQuestionRepository(openAppDatabase(factory));
    expect((await reopened.findAll()).map((q) => q.toSnapshot())).toEqual(book.questions.map((q) => q.toSnapshot()));
    expect((await reopened.listTextbooks()).map((t) => t.toSnapshot())).toEqual([book.textbook.toSnapshot()]);
  });

  it('問題は設計どおりのレコードで、冊の取り込み日時を付けて保存する', async () => {
    const db = openAppDatabase(new IDBFactory());
    const book = fictionalBook('GK04', [7]);
    await new IndexedDbQuestionRepository(db).saveTextbook(book.textbook, book.questions);
    const records = await db.run([STORES.questions], 'readonly', (tx) => requestResult(tx.objectStore(STORES.questions).getAll()));
    expect(records).toEqual([questionToRecord(book.questions[0]!, book.textbook.importedAt)]);
  });

  it('壊れたレコードは読み飛ばし、ID だけをログに出して、1回だけ報告する', async () => {
    const db = openAppDatabase(new IDBFactory());
    const logger = quietLogger();
    const repo = new IndexedDbQuestionRepository(db, { logger });
    const book = fictionalBook('GK02', [1, 2]);
    await repo.saveTextbook(book.textbook, book.questions);
    await db.run([STORES.questions], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORES.questions);
      store.put({ ...questionToRecord(book.questions[1]!, book.textbook.importedAt), stem: 42 });
      store.put({ id: 'broken', stem: '架空の壊れた問題文' });
    });
    expect((await new IndexedDbQuestionRepository(db, { logger }).findAll()).map((q) => q.id)).toEqual(['GK02-0001']);

    const fresh = new IndexedDbQuestionRepository(db, { logger: quietLogger() });
    expect(await fresh.takeSkippedReport()).toBeNull();
    await fresh.findAll();
    expect(await fresh.takeSkippedReport()).toEqual({ count: 2, subjects: ['GK02'] });
    expect(await fresh.takeSkippedReport()).toBeNull();

    const logged = JSON.stringify(logger.warn.mock.calls);
    expect(logged).toContain('GK02-0002');
    expect(logged).toContain('（ID 不明）');
    expect(logged).not.toMatch(/みかん|架空/);
  });

  it('ほかのタブの保存を知らせ合い、知らされた側は読み直す', async () => {
    const factory = new IDBFactory();
    const bus = new FakeBroadcastBus();
    const tabA = new IndexedDbQuestionRepository(openAppDatabase(factory), { channel: new BroadcastChangeChannel(bus.create) });
    const tabB = new IndexedDbQuestionRepository(openAppDatabase(factory), { channel: new BroadcastChangeChannel(bus.create) });
    const onB = vi.fn();
    tabB.subscribe(onB);
    expect(await tabB.findAll()).toEqual([]); // メモリに持つ
    const book = fictionalBook('GK01', [1]);
    await tabA.saveTextbook(book.textbook, book.questions);
    expect(onB).toHaveBeenCalledTimes(1);
    expect((await tabB.findAll()).map((q) => q.id)).toEqual(['GK01-0001']);
  });

  it('アプリより新しい版のデータなら、どの操作も NewerDataVersionError', async () => {
    const factory = new IDBFactory();
    await new Promise<void>((resolve) => {
      const request = factory.open(DB_NAME, DB_VERSION + 1);
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
    });
    const repo = new IndexedDbQuestionRepository(openAppDatabase(factory));
    const book = fictionalBook('GK01', [1]);
    await expect(repo.findAll()).rejects.toBeInstanceOf(NewerDataVersionError);
    await expect(repo.listTextbooks()).rejects.toBeInstanceOf(NewerDataVersionError);
    await expect(repo.saveTextbook(book.textbook, book.questions)).rejects.toBeInstanceOf(NewerDataVersionError);
    await expect(repo.deleteTextbook('GK01')).rejects.toBeInstanceOf(NewerDataVersionError);
  });

  it('ほかのタブが新しい版で開いた後は、メモリに持った問題も返さない', async () => {
    const factory = new IDBFactory();
    const repo = new IndexedDbQuestionRepository(openAppDatabase(factory));
    const book = fictionalBook('GK01', [1]);
    await repo.saveTextbook(book.textbook, book.questions);
    expect(await repo.findAll()).toHaveLength(1);
    await new Promise<void>((resolve) => {
      const request = factory.open(DB_NAME, DB_VERSION + 1);
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
    });
    await expect(repo.findAll()).rejects.toBeInstanceOf(NewerDataVersionError);
  });
});
