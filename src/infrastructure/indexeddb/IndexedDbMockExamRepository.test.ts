import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { QuestionId } from '../../domain/question/QuestionId';
import { NewerDataVersionError } from '../../domain/shared/errors';
import { FakeBroadcastBus } from '../../testing/FakeBroadcastBus';
import { describeMockExamRepositoryContract } from '../../testing/mockExamRepositoryContract';
import { mockExamOf } from '../../testing/mockExams';
import { sessionOf } from '../../testing/quizSessions';
import { mockExamToRecord } from '../serialization/MockExamMapper';
import { sessionToRecord } from '../serialization/QuizSessionMapper';
import { BroadcastChangeChannel } from './changeChannel';
import { DB_NAME, DB_VERSION, openAppDatabase, STORES } from './database';
import { requestResult } from './idb';
import { IndexedDbMockExamRepository } from './IndexedDbMockExamRepository';
import { IndexedDbQuizSessionRepository } from './IndexedDbQuizSessionRepository';

const ids = [QuestionId.of('GK02', 1), QuestionId.of('GK05', 2)];

describeMockExamRepositoryContract(
  'IndexedDbMockExamRepository',
  () => new IndexedDbMockExamRepository(openAppDatabase(new IDBFactory()), { logger: { warn: vi.fn() } }),
);

describe('IndexedDbMockExamRepository', () => {
  it('保存した模試は、開き直しても読める。レコードは設計どおりの形', async () => {
    const factory = new IDBFactory();
    const db = openAppDatabase(factory);
    const exam = mockExamOf('exam-uuid', ids, '2026-12-17T03:00:00.000Z').select('a', new Date('2026-12-17T03:01:00.000Z'));
    await new IndexedDbMockExamRepository(db).save(exam);
    const records = await db.run([STORES.sessions], 'readonly', (tx) => requestResult(tx.objectStore(STORES.sessions).getAll()));
    expect(records).toEqual([mockExamToRecord(exam)]);
    const reopened = new IndexedDbMockExamRepository(openAppDatabase(factory));
    expect((await reopened.findActive())?.toSnapshot()).toEqual(exam.toSnapshot());
  });

  it('演習と模試は同じ保存場所でも混ざらない（相手のレコードは無いものとし、壊れたとは数えない）', async () => {
    const db = openAppDatabase(new IDBFactory());
    const logger = { warn: vi.fn() };
    const exams = new IndexedDbMockExamRepository(db, { logger });
    const sessions = new IndexedDbQuizSessionRepository(db, { logger });
    await exams.save(mockExamOf('exam-1', ids, '2026-12-17T03:00:00.000Z'));
    await sessions.save(sessionOf('session-1', ids, '2026-12-17T04:00:00.000Z'));
    expect((await exams.findActive())?.id).toBe('exam-1');
    expect((await sessions.findActive())?.id).toBe('session-1');
    expect(await exams.findById('session-1')).toBeNull();
    expect(await sessions.findById('exam-1')).toBeNull();
    await sessions.prune(0);
    expect(await exams.findById('exam-1')).not.toBeNull();
    expect(await exams.takeSkippedCount()).toBe(0);
    expect(await sessions.takeSkippedCount()).toBe(0);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('壊れたレコードは読み飛ばし、数は1件につき1回だけ報告する（ログは ID だけ）', async () => {
    const db = openAppDatabase(new IDBFactory());
    const logger = { warn: vi.fn() };
    const good = mockExamOf('good', ids, '2026-12-17T03:00:00.000Z');
    await db.run([STORES.sessions], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORES.sessions);
      store.put(mockExamToRecord(good));
      store.put({ ...mockExamToRecord(good), id: 'broken-1', updatedAt: '2026-12-18T00:00:00.000Z', position: 9 });
      store.put({ ...sessionToRecord(sessionOf('practice', ids, '2026-12-17T03:00:00.000Z')) });
    });
    const repo = new IndexedDbMockExamRepository(db, { logger });
    expect((await repo.findActive())?.id).toBe('good');
    expect(await repo.findFinished()).toEqual([]);
    expect(await repo.findById('broken-1')).toBeNull();
    expect(await repo.takeSkippedCount()).toBe(1);
    expect(await repo.takeSkippedCount()).toBe(0);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logger.warn.mock.calls)).toContain('broken-1');
  });

  it('ほかのタブの保存を知らせ合う', async () => {
    const factory = new IDBFactory();
    const bus = new FakeBroadcastBus();
    const tabA = new IndexedDbMockExamRepository(openAppDatabase(factory), { channel: new BroadcastChangeChannel(bus.create) });
    const tabB = new IndexedDbMockExamRepository(openAppDatabase(factory), { channel: new BroadcastChangeChannel(bus.create) });
    const onB = vi.fn();
    tabB.subscribe(onB);
    await tabA.save(mockExamOf('from-a', ids, '2026-12-17T03:00:00.000Z'));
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
    const repo = new IndexedDbMockExamRepository(openAppDatabase(factory));
    await expect(repo.findActive()).rejects.toBeInstanceOf(NewerDataVersionError);
  });
});
