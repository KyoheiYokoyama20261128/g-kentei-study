import { NewerDataVersionError, StorageUnavailableError } from '../../domain/shared/errors';

/**
 * IndexedDB の薄いラッパー（design.md 3.4）。
 * - 開く: アプリより新しい版の DB は NewerDataVersionError、使えなければ StorageUnavailableError
 * - ほかのタブが新しい版で開いた（versionchange）: 接続を閉じ、以後の操作をすべて NewerDataVersionError にする
 * - iPhone で裏から戻ったときなどに接続が切れていたら（InvalidStateError）、1回だけ開き直してやり直す
 *
 * トランザクションの中では IndexedDB の要求（request）の結果だけを待つこと（ほかの Promise を待つとトランザクションが閉じる）
 */

export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB の要求が失敗しました'));
  });
}

/** トランザクションが確定（complete）したら解決する。中止・失敗なら reject */
export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new DOMException('トランザクションが中止されました', 'AbortError'));
    tx.onerror = () => {
      // 個々の要求の失敗は onabort でまとめて扱う（既定でトランザクションは中止される）
    };
  });
}

/** 版を上げるときの処理（onupgradeneeded の中で呼ぶ。transaction は版を上げるトランザクション） */
export type UpgradeHandler = (db: IDBDatabase, transaction: IDBTransaction, oldVersion: number, newVersion: number) => void;

export interface DatabaseOptions {
  /** IndexedDB の入口（本番は window.indexedDB、テストでは fake-indexeddb の IDBFactory）。無ければ StorageUnavailableError */
  readonly factory: IDBFactory | undefined;
  readonly name: string;
  readonly version: number;
  readonly upgrade: UpgradeHandler;
  /** ほかのタブが新しい版で開いた（この接続は閉じた）。画面に「新しいバージョンのデータです」を出すのに使う */
  readonly onVersionChange?: () => void;
}

const isError = (e: unknown, name: string) => typeof e === 'object' && e !== null && (e as { name?: unknown }).name === name;

/** 1つの DB への接続（必要になったときに開く。開き直しと versionchange を扱う） */
export class Database {
  private connection: Promise<IDBDatabase> | null = null;
  /** ほかのタブが新しい版で開いた（以後は読み書きしない） */
  private superseded = false;

  constructor(private readonly options: DatabaseOptions) {}

  /**
   * storeNames のトランザクションで work を実行し、確定してから結果を返す。
   * work が投げたらトランザクションを中止する（書き込みは何も残らない）
   */
  async run<T>(storeNames: readonly string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T>): Promise<T> {
    let tx: IDBTransaction;
    try {
      tx = (await this.open()).transaction([...storeNames], mode);
    } catch (e) {
      // 接続が切れていた（閉じられた）。1回だけ開き直す
      if (!isError(e, 'InvalidStateError')) throw e;
      this.connection = null;
      tx = (await this.open()).transaction([...storeNames], mode);
    }
    const done = transactionDone(tx);
    try {
      const result = await work(tx);
      await done;
      return result;
    } catch (e) {
      try {
        tx.abort();
      } catch {
        // もう確定・中止している
      }
      await done.catch(() => undefined);
      throw e;
    }
  }

  /** ほかのタブが新しい版で開いた後なら NewerDataVersionError（メモリに持った値を返す前に確かめる） */
  ensureUsable(): void {
    if (this.superseded) throw new NewerDataVersionError();
  }

  /** 接続を閉じる（テスト・削除のため） */
  async close(): Promise<void> {
    const connection = this.connection;
    this.connection = null;
    if (connection !== null) (await connection.catch(() => null))?.close();
  }

  private open(): Promise<IDBDatabase> {
    if (this.superseded) return Promise.reject(new NewerDataVersionError());
    this.connection ??= this.openConnection().catch((e: unknown) => {
      this.connection = null;
      throw e;
    });
    return this.connection;
  }

  private openConnection(): Promise<IDBDatabase> {
    const { factory, name, version, upgrade } = this.options;
    return new Promise((resolve, reject) => {
      if (factory === undefined) {
        reject(new StorageUnavailableError('IndexedDB が使えません'));
        return;
      }
      let request: IDBOpenDBRequest;
      try {
        request = factory.open(name, version);
      } catch (e) {
        reject(new StorageUnavailableError('IndexedDB を開けません', { cause: e }));
        return;
      }
      request.onupgradeneeded = (event) => {
        const tx = request.transaction;
        if (tx === null) return;
        try {
          upgrade(request.result, tx, event.oldVersion, event.newVersion ?? version);
        } catch (e) {
          // 途中で失敗したら版も上がらず元のまま（トランザクションごと中止）
          console.error('保存データの更新に失敗しました', e);
          tx.abort();
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          this.superseded = true;
          this.connection = null;
          this.options.onVersionChange?.();
        };
        // ブラウザが接続を閉じた（容量の都合など）。次の操作で開き直す
        db.onclose = () => {
          this.connection = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        const error = request.error;
        if (error?.name === 'VersionError') reject(new NewerDataVersionError('保存データがこのアプリより新しい形式です', { cause: error }));
        else reject(new StorageUnavailableError('IndexedDB を開けません', { cause: error }));
      };
      request.onblocked = () => {
        // 古い版の接続（ほかのタブ）が閉じるのを待つ。このアプリの接続は versionchange で閉じるので、通常はすぐ進む
        console.warn('保存データの更新を待っています（ほかのタブを閉じてください）');
      };
    });
  }
}
