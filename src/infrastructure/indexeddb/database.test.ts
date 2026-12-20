import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { NewerDataVersionError, StorageUnavailableError } from '../../domain/shared/errors';
import { STORAGE_PREFIX } from '../storageKeys';
import { createUpgrade, DB_NAME, DB_VERSION, openAppDatabase, SCHEMA_UPGRADES, STORES } from './database';
import { Database, requestResult } from './idb';

/** 版 version の DB を、このアプリの外から直接開く（新しい版のアプリ・ほかのタブのつもり） */
function openRaw(factory: IDBFactory, version: number, upgrade?: (db: IDBDatabase) => void): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, version);
    request.onupgradeneeded = () => upgrade?.(request.result);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const countQuestions = (db: Database) => db.run([STORES.questions], 'readonly', (tx) => requestResult(tx.objectStore(STORES.questions).count()));

describe('openAppDatabase（版3）', () => {
  it('g-kentei-study: で始まる名前で、設計どおりのストアとインデックスを作る', async () => {
    expect(DB_NAME.startsWith(STORAGE_PREFIX)).toBe(true);
    const factory = new IDBFactory();
    await countQuestions(openAppDatabase(factory));
    const raw = await openRaw(factory, DB_VERSION);
    expect([...raw.objectStoreNames].sort()).toEqual(['answerMarks', 'answers', 'bookmarks', 'easyExplanations', 'questionPacks', 'questions', 'sessions', 'textbooks']);
    const tx = raw.transaction([...raw.objectStoreNames], 'readonly');
    const shape = (name: string) => {
      const store = tx.objectStore(name);
      return { keyPath: store.keyPath, indexes: [...store.indexNames].map((i) => [i, store.index(i).keyPath, store.index(i).unique]) };
    };
    expect(shape('questions')).toEqual({ keyPath: 'id', indexes: [['subject', 'subject', false]] });
    expect(shape('textbooks')).toEqual({ keyPath: 'subject', indexes: [] });
    expect(shape('answers')).toEqual({ keyPath: 'id', indexes: [['answeredAt', 'answeredAt', false], ['questionId', 'questionId', false]] });
    expect(shape('sessions')).toEqual({ keyPath: 'id', indexes: [['kind', 'kind', false], ['updatedAt', 'updatedAt', false]] });
    expect(shape('bookmarks')).toEqual({ keyPath: 'questionId', indexes: [] });
    expect(shape('questionPacks')).toEqual({ keyPath: 'packId', indexes: [['code', 'code', true]] });
    expect(shape('answerMarks')).toEqual({ keyPath: 'answerId', indexes: [] });
    expect(shape('easyExplanations')).toEqual({ keyPath: 'questionId', indexes: [] });
    raw.close();
  });

  it('版1の DB は、回答・ブックマークを残したまま今の版にする（「自信なし」の印・やさしい解説のストアを足す）', async () => {
    const factory = new IDBFactory();
    const v1 = new Database({ factory, name: DB_NAME, version: 1, upgrade: createUpgrade({ 1: SCHEMA_UPGRADES[1]! }, {}) });
    const answer = { id: 'a1', questionId: 'GK01-0001' };
    await v1.run([STORES.answers], 'readwrite', async (tx) => void tx.objectStore(STORES.answers).put(answer));
    await v1.close();
    const db = openAppDatabase(factory);
    expect(await db.run([STORES.answers], 'readonly', (tx) => requestResult(tx.objectStore(STORES.answers).getAll()))).toEqual([answer]);
    expect(await db.run([STORES.answerMarks], 'readonly', (tx) => requestResult(tx.objectStore(STORES.answerMarks).count()))).toBe(0);
    expect(await db.run([STORES.easyExplanations], 'readonly', (tx) => requestResult(tx.objectStore(STORES.easyExplanations).count()))).toBe(0);
  });

  it('アプリより新しい版の DB は NewerDataVersionError（壊れたデータとは扱わず、何も書き換えない）', async () => {
    const factory = new IDBFactory();
    (await openRaw(factory, DB_VERSION + 1, (db) => db.createObjectStore('future'))).close();
    await expect(countQuestions(openAppDatabase(factory))).rejects.toBeInstanceOf(NewerDataVersionError);
    const raw = await openRaw(factory, DB_VERSION + 1);
    expect([...raw.objectStoreNames]).toEqual(['future']);
    raw.close();
  });

  it('IndexedDB が無い・開けないときは StorageUnavailableError', async () => {
    await expect(countQuestions(openAppDatabase(undefined))).rejects.toBeInstanceOf(StorageUnavailableError);
    const throwing = { open: () => { throw new DOMException('denied', 'SecurityError'); } } as unknown as IDBFactory;
    await expect(countQuestions(openAppDatabase(throwing))).rejects.toBeInstanceOf(StorageUnavailableError);
  });

  it('ほかのタブが新しい版で開いたら接続を閉じて知らせ、以後の読み書きを NewerDataVersionError にする', async () => {
    const factory = new IDBFactory();
    const onVersionChange = vi.fn();
    const db = openAppDatabase(factory, onVersionChange);
    await countQuestions(db);
    // この接続が閉じないと新しい版は開けない（blocked）。閉じるので開ける
    const newer = await openRaw(factory, DB_VERSION + 1);
    expect(onVersionChange).toHaveBeenCalledTimes(1);
    expect(() => db.ensureUsable()).toThrow(NewerDataVersionError);
    await expect(countQuestions(db)).rejects.toBeInstanceOf(NewerDataVersionError);
    newer.close();
  });

  it('接続が切れていたら（iPhone で裏から戻ったときなど）1回だけ開き直してやり直す', async () => {
    const factory = new IDBFactory();
    const open = vi.spyOn(factory, 'open');
    const db = openAppDatabase(factory);
    // 1回目のトランザクションの中で接続を閉じる（確定した後に閉じる）
    await db.run([STORES.questions], 'readonly', async (tx) => {
      tx.db.close();
    });
    expect(await countQuestions(db)).toBe(0);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('work が投げたらトランザクションを中止し、書き込みを残さない', async () => {
    const db = openAppDatabase(new IDBFactory());
    await expect(
      db.run([STORES.textbooks], 'readwrite', async (tx) => {
        tx.objectStore(STORES.textbooks).put({ subject: 'GK01' });
        throw new Error('途中で失敗');
      }),
    ).rejects.toThrow('途中で失敗');
    expect(await db.run([STORES.textbooks], 'readonly', (tx) => requestResult(tx.objectStore(STORES.textbooks).count()))).toBe(0);
  });
});

describe('版を上げる（レコードの移行）', () => {
  const name = `${STORAGE_PREFIX}migration-test`;
  const v1 = (factory: IDBFactory) => new Database({ factory, name, version: 1, upgrade: createUpgrade(SCHEMA_UPGRADES, {}) });
  const put = (db: Database, record: object) => db.run([STORES.answers], 'readwrite', async (tx) => void tx.objectStore(STORES.answers).put(record));
  const all = (db: Database) => db.run([STORES.answers], 'readonly', (tx) => requestResult(tx.objectStore(STORES.answers).getAll()));
  const upgrades2 = { ...SCHEMA_UPGRADES, 2: () => undefined };

  it('元の版のレコードを、版を上げるトランザクションの中で今の形に書き換える', async () => {
    const factory = new IDBFactory();
    const old = v1(factory);
    await put(old, { id: 'a1', questionId: 'GK01-0001' });
    await old.close();
    const v2 = new Database({ factory, name, version: 2, upgrade: createUpgrade(upgrades2, { answers: { 1: (r) => ({ ...r, mode: 'practice' }) } }) });
    expect(await all(v2)).toEqual([{ id: 'a1', questionId: 'GK01-0001', mode: 'practice' }]);
  });

  it('移行に失敗したら版も上がらず元のまま（開けない）', async () => {
    const factory = new IDBFactory();
    const old = v1(factory);
    await put(old, { id: 'a1' });
    await old.close();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failing = new Database({
      factory,
      name,
      version: 2,
      upgrade: createUpgrade(upgrades2, { answers: { 1: () => { throw new Error('移せない'); } } }),
    });
    await expect(all(failing)).rejects.toBeInstanceOf(StorageUnavailableError);
    error.mockRestore();
    expect(await all(v1(factory))).toEqual([{ id: 'a1' }]);
  });

  it('作る手順の無い版にはしない', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const db = new Database({ factory: new IDBFactory(), name, version: DB_VERSION + 1, upgrade: createUpgrade(SCHEMA_UPGRADES, {}) });
    await expect(all(db)).rejects.toBeInstanceOf(StorageUnavailableError);
    error.mockRestore();
  });
});
