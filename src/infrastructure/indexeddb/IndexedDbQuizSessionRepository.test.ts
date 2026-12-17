import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { QuestionId } from '../../domain/question/QuestionId';
import { NewerDataVersionError } from '../../domain/shared/errors';
import { FakeBroadcastBus } from '../../testing/FakeBroadcastBus';
import { describeQuizSessionRepositoryContract } from '../../testing/quizSessionRepositoryContract';
import { sessionOf } from '../../testing/quizSessions';
import { sessionToRecord } from '../serialization/QuizSessionMapper';
import { BroadcastChangeChannel } from './changeChannel';
import { DB_NAME, DB_VERSION, openAppDatabase, STORES } from './database';
import { requestResult } from './idb';
import { IndexedDbQuizSessionRepository } from './IndexedDbQuizSessionRepository';

const ids = [QuestionId.of('GK05', 1), QuestionId.of('GK05', 2)];

describeQuizSessionRepositoryContract(
  'IndexedDbQuizSessionRepository',
  () => new IndexedDbQuizSessionRepository(openAppDatabase(new IDBFactory()), { logger: { warn: vi.fn() } }),
);

describe('IndexedDbQuizSessionRepository', () => {
  it('保存したセッションは、開き直しても読める。レコードは設計どおりの形', async () => {
    const factory = new IDBFactory();
    const db = openAppDatabase(factory);
    const session = sessionOf('session-uuid', ids, '2026-12-17T03:00:00.000Z').skip(new Date('2026-12-17T03:01:00.000Z'));
    await new IndexedDbQuizSessionRepository(db).save(session);
    const records = await db.run([STORES.sessions], 'readonly', (tx) => requestResult(tx.objectStore(STORES.sessions).getAll()));
    expect(records).toEqual([sessionToRecord(session)]);
    const reopened = new IndexedDbQuizSessionRepository(openAppDatabase(factory));
    expect((await reopened.findActive())?.toSnapshot()).toEqual(session.toSnapshot());
  });

  it('壊れたレコード・模試（第3段階）のレコードは読み飛ばし（数は1件につき1回だけ報告する）、整理でも消さない', async () => {
    const db = openAppDatabase(new IDBFactory());
    const logger = { warn: vi.fn() };
    const good = sessionOf('good', ids, '2026-12-17T03:00:00.000Z');
    await db.run([STORES.sessions], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORES.sessions);
      store.put(sessionToRecord(good));
      store.put({ ...sessionToRecord(good), id: 'broken-1', updatedAt: '2026-12-18T00:00:00.000Z', position: 9 });
      store.put({ id: 'mock-1', kind: 'mock', updatedAt: '2026-12-18T00:00:00.000Z' });
    });
    const repo = new IndexedDbQuizSessionRepository(db, { logger });
    expect((await repo.findActive())?.id).toBe('good');
    expect(await repo.takeSkippedCount()).toBe(1); // broken-1
    expect(await repo.findById('broken-1')).toBeNull();
    expect(await repo.findById('mock-1')).toBeNull();
    await repo.findActive();
    expect(logger.warn).toHaveBeenCalledTimes(2); // broken-1（findActive・findById）と mock-1（findById）を1回ずつ
    expect(await repo.takeSkippedCount()).toBe(1); // 新しく見つけた mock-1 だけ
    expect(await repo.takeSkippedCount()).toBe(0);
    expect(JSON.stringify(logger.warn.mock.calls)).toContain('broken-1');
    await repo.prune(0);
    const keys = await db.run([STORES.sessions], 'readonly', (tx) => requestResult(tx.objectStore(STORES.sessions).getAllKeys()));
    expect(keys).toEqual(['broken-1', 'good', 'mock-1']);
  });

  it('ほかのタブの保存を知らせ合う', async () => {
    const factory = new IDBFactory();
    const bus = new FakeBroadcastBus();
    const tabA = new IndexedDbQuizSessionRepository(openAppDatabase(factory), { channel: new BroadcastChangeChannel(bus.create) });
    const tabB = new IndexedDbQuizSessionRepository(openAppDatabase(factory), { channel: new BroadcastChangeChannel(bus.create) });
    const onB = vi.fn();
    tabB.subscribe(onB);
    await tabA.save(sessionOf('from-a', ids, '2026-12-17T03:00:00.000Z'));
    expect(onB).toHaveBeenCalledTimes(1);
    expect((await tabB.findActive())?.id).toBe('from-a');
  });

  it('アプリより新しい版のデータなら NewerDataVersionError', async () => {
    const factory = new IDBFactory();
    await new Promise<void>((resolve) => {
      const request = factory.open(DB_NAME, DB_VERSION + 1);
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
    });
    const repo = new IndexedDbQuizSessionRepository(openAppDatabase(factory));
    await expect(repo.findActive()).rejects.toBeInstanceOf(NewerDataVersionError);
    await expect(repo.save(sessionOf('s', ids, '2026-12-17T03:00:00.000Z'))).rejects.toBeInstanceOf(NewerDataVersionError);
  });
});
