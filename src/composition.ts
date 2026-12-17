import type { PdfReader } from './application/import/PdfReader';
import { TextbookImportService } from './application/import/TextbookImportService';
import { SerialExecutor } from './application/SerialExecutor';
import type { QuestionRepository } from './domain/question/QuestionRepository';
import type { Clock } from './domain/shared/Clock';
import { BroadcastChangeChannel, browserBroadcastChannel, type BroadcastChannelLike } from './infrastructure/indexeddb/changeChannel';
import { openAppDatabase } from './infrastructure/indexeddb/database';
import { IndexedDbQuestionRepository } from './infrastructure/indexeddb/IndexedDbQuestionRepository';
import { PdfJsReader } from './infrastructure/pdf/PdfJsReader';
import { SystemClock } from './infrastructure/SystemClock';

export interface Services {
  textbookImport: TextbookImportService;
  /** UI が日時の表示に使う現在時刻（テスト・開発で固定できるように） */
  clock: Clock;
  /** ほかのタブが新しい版で保存データを開いたか（開いたら、この画面は読み書きをやめて再読み込みを促す。design.md 3.4） */
  dataVersion: DataVersionStatus;
  /** 起動時に頼んだ保存領域の永続化の結果（設定の画面の「この端末の保存」に出す。design.md 5.5） */
  persistentStorage: Promise<boolean>;
}

/** 保存データの版の状態（ほかのタブが新しい版で開いたら superseded） */
export interface DataVersionStatus {
  isSuperseded(): boolean;
  subscribe(listener: () => void): () => void;
}

export interface CreateServicesOptions {
  /** 既定は PdfJsReader（開発・通しのテストでは main.tsx が FakePdfReader を渡す） */
  pdfReader?: PdfReader;
  /** 既定は IndexedDbQuestionRepository（indexedDB の DB `g-kentei-study:main`） */
  questions?: QuestionRepository;
  /** 既定は window.indexedDB（questions を渡したときは使わない） */
  indexedDB?: IDBFactory;
  /** 既定は BroadcastChannel（ほかのタブへの変更の通知） */
  broadcastChannel?: (name: string) => BroadcastChannelLike;
  clock?: Clock;
  persistentStorage?: Promise<boolean>;
}

/** pdf.js の補助ファイル（cmaps・標準フォント）の置き場所（vite.config.ts の pdfjsAssets。GitHub Pages では /g-kentei-study/pdfjs/） */
const PDFJS_ASSETS_BASE = `${import.meta.env.BASE_URL}pdfjs/`;

/**
 * 依存の組み立て（composition root）。どの実装を使うかはここだけで決める（design.md 0.5）。
 * IndexedDB は最初に読み書きしたときに開く（開けないときのエラーは各画面の読み込みで出る）
 */
export function createServices(options: CreateServicesOptions = {}): Services {
  const clock = options.clock ?? new SystemClock();
  const dataVersion = new DataVersionSignal();
  const questions = options.questions ?? createIndexedDbRepository(options, () => dataVersion.supersede());
  // 変更操作（取り込み・回答・復元）はサービスをまたいで1つずつ実行する（design.md 2.8）
  const serial = new SerialExecutor();
  const reader = options.pdfReader ?? new PdfJsReader(PDFJS_ASSETS_BASE);
  return {
    textbookImport: new TextbookImportService(reader, questions, clock, serial),
    clock,
    dataVersion,
    persistentStorage: options.persistentStorage ?? Promise.resolve(false),
  };
}

function createIndexedDbRepository(options: CreateServicesOptions, onVersionChange: () => void): QuestionRepository {
  const factory = options.indexedDB ?? (typeof indexedDB === 'undefined' ? undefined : indexedDB);
  const db = openAppDatabase(factory, onVersionChange);
  const channel = new BroadcastChangeChannel(options.broadcastChannel ?? browserBroadcastChannel());
  return new IndexedDbQuestionRepository(db, { channel });
}

/** ほかのタブが新しい版で開いた（versionchange）ことを画面に知らせる */
class DataVersionSignal implements DataVersionStatus {
  private superseded = false;
  private readonly listeners = new Set<() => void>();

  isSuperseded(): boolean {
    return this.superseded;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  supersede(): void {
    if (this.superseded) return;
    this.superseded = true;
    for (const listener of [...this.listeners]) listener();
  }
}
