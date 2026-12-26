import { storageKeys } from '../storageKeys';
import { migrateRecord, RECORD_MIGRATIONS, type RecordMigrations } from '../serialization/migrations';
import { Database, type UpgradeHandler } from './idb';

/**
 * DB の名前・版・ストア（design.md 3.2・3.4）。**DB の版 = 保存形式の schemaVersion**。
 * 形を変えるときは DB_VERSION を上げ、SCHEMA_UPGRADES（ストア・インデックス）と migrations.ts（レコード）に足す
 */
export const DB_NAME = storageKeys.database;
export const DB_VERSION = 3;

export const STORES = {
  questions: 'questions',
  textbooks: 'textbooks',
  answers: 'answers',
  sessions: 'sessions',
  /** 第2段階（ストアは版1で作っておく） */
  bookmarks: 'bookmarks',
  /** 問題の追加（予定。design.md 4.8。ストアは版1で作っておく） */
  questionPacks: 'questionPacks',
  /** 回答に付ける「自信なし」の印（版2で足した。PR 20） */
  answerMarks: 'answerMarks',
  /** やさしい解説（版3で足した。PR 27。design.md 4.9） */
  easyExplanations: 'easyExplanations',
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];

/** 版 n にするときのストア・インデックスの追加（キーは作る版） */
export type SchemaUpgrade = (db: IDBDatabase, transaction: IDBTransaction) => void;

export const SCHEMA_UPGRADES: Readonly<Record<number, SchemaUpgrade>> = {
  1: (db) => {
    db.createObjectStore(STORES.questions, { keyPath: 'id' }).createIndex('subject', 'subject');
    db.createObjectStore(STORES.textbooks, { keyPath: 'subject' });
    const answers = db.createObjectStore(STORES.answers, { keyPath: 'id' });
    answers.createIndex('questionId', 'questionId');
    answers.createIndex('answeredAt', 'answeredAt');
    const sessions = db.createObjectStore(STORES.sessions, { keyPath: 'id' });
    sessions.createIndex('kind', 'kind');
    sessions.createIndex('updatedAt', 'updatedAt');
    db.createObjectStore(STORES.bookmarks, { keyPath: 'questionId' });
    db.createObjectStore(STORES.questionPacks, { keyPath: 'packId' }).createIndex('code', 'code', { unique: true });
  },
  // 版2（PR 20）: 「自信なし」の印のストアを足す。ほかのストアのレコードの形は変えない（移行は要らない）
  2: (db) => {
    db.createObjectStore(STORES.answerMarks, { keyPath: 'answerId' });
  },
  // 版3（PR 27）: やさしい解説のストアを足す。ほかのストアのレコードの形は変えない（移行は要らない）
  3: (db) => {
    db.createObjectStore(STORES.easyExplanations, { keyPath: 'questionId' });
  },
};

/**
 * 元の版から1つずつストアを足し、そのあとレコードを今の形に書き換える（同じ版を上げるトランザクションの中。
 * 途中で失敗したら版も上がらず元のまま）
 */
export function createUpgrade(
  upgrades: Readonly<Record<number, SchemaUpgrade>> = SCHEMA_UPGRADES,
  recordMigrations: RecordMigrations = RECORD_MIGRATIONS,
): UpgradeHandler {
  return (db, transaction, oldVersion, newVersion) => {
    for (let v = oldVersion + 1; v <= newVersion; v++) {
      const upgrade = upgrades[v];
      if (upgrade === undefined) throw new Error(`版 ${v} にする手順がありません`);
      upgrade(db, transaction);
    }
    if (oldVersion < 1) return; // 新しく作った DB にはレコードが無い
    for (const store of Object.keys(recordMigrations)) {
      if (!db.objectStoreNames.contains(store)) continue;
      const request = transaction.objectStore(store).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor === null) return;
        try {
          cursor.update(migrateRecord(store, cursor.value, oldVersion, newVersion, recordMigrations));
          cursor.continue();
        } catch (e) {
          // 1件でも移せなければ全体を中止する（版は上がらず元のまま。次に開いたときにまた試す）
          console.error(`保存データ（${store}）の更新に失敗しました`, e);
          transaction.abort();
        }
      };
    }
  };
}

/** このアプリの DB（必要になったときに開く）。資格ごとに分け、ストアと版は同じ（name は storageKeys の DB 名。PR 35） */
export function openAppDatabase(factory: IDBFactory | undefined, onVersionChange?: () => void, name: string = DB_NAME): Database {
  return new Database({ factory, name, version: DB_VERSION, upgrade: createUpgrade(), onVersionChange });
}
