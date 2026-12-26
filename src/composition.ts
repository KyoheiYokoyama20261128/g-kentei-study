import { BackupService } from './application/backup/BackupService';
import { MockExamService } from './application/exam/MockExamService';
import { EasyExplanationService } from './application/explanations/EasyExplanationService';
import type { PdfReader } from './application/import/PdfReader';
import { TextbookImportService } from './application/import/TextbookImportService';
import { LearningService } from './application/learning/LearningService';
import { SkippedRecordsService } from './application/learning/SkippedRecordsService';
import { QuizService } from './application/quiz/QuizService';
import { SerialExecutor } from './application/SerialExecutor';
import type { SettingsStore } from './application/settings/SettingsStore';
import { CONFIRM_AFTER_DAYS, REVIEW_INTERVALS_DAYS } from './config/reviewIntervals';
import type { MockExamRepository } from './domain/exam/MockExamRepository';
import type { LearningRecordRepository } from './domain/learning/LearningRecordRepository';
import type { EasyExplanationRepository } from './domain/question/EasyExplanationRepository';
import { IntervalReviewPolicy } from './domain/learning/ReviewPolicy';
import type { QuestionRepository } from './domain/question/QuestionRepository';
import type { QuizSessionRepository } from './domain/quiz/QuizSessionRepository';
import type { Clock } from './domain/shared/Clock';
import type { IdGenerator } from './domain/shared/IdGenerator';
import type { Random } from './domain/shared/Random';
import { BrowserBackupFileGateway, type BackupFileGateway } from './infrastructure/backup/BackupFileGateway';
import { JsonBackupSerializer } from './infrastructure/backup/JsonBackupSerializer';
import { BroadcastChangeChannel, browserBroadcastChannel, type BroadcastChannelLike } from './infrastructure/indexeddb/changeChannel';
import { openAppDatabase } from './infrastructure/indexeddb/database';
import type { Database } from './infrastructure/indexeddb/idb';
import { IndexedDbEasyExplanationRepository } from './infrastructure/indexeddb/IndexedDbEasyExplanationRepository';
import { IndexedDbLearningRecordRepository } from './infrastructure/indexeddb/IndexedDbLearningRecordRepository';
import { IndexedDbMockExamRepository } from './infrastructure/indexeddb/IndexedDbMockExamRepository';
import { IndexedDbQuestionRepository } from './infrastructure/indexeddb/IndexedDbQuestionRepository';
import { IndexedDbQuizSessionRepository } from './infrastructure/indexeddb/IndexedDbQuizSessionRepository';
import { MathRandom } from './infrastructure/MathRandom';
import { PdfJsReader } from './infrastructure/pdf/PdfJsReader';
import { LocalSettingsStore } from './infrastructure/settings/LocalSettingsStore';
import { SystemClock } from './infrastructure/SystemClock';
import { UuidGenerator } from './infrastructure/UuidGenerator';

export interface Services {
  textbookImport: TextbookImportService;
  /** やさしい解説（取り込み・表示・消す。design.md 4.9） */
  easyExplanations: EasyExplanationService;
  quiz: QuizService;
  /** 模試（design.md 2.6・2.8） */
  mockExam: MockExamService;
  learning: LearningService;
  /** 読み込めなかった（壊れた）レコードの報告（ホームに1回出す。design.md 3.3） */
  skippedRecords: SkippedRecordsService;
  settings: SettingsStore;
  /** 学習記録と設定のバックアップ（書き出し・読み込み。design.md 3.7） */
  backup: BackupService;
  /** バックアップファイルの保存（共有シート・ダウンロード）と選択（ブラウザの部分） */
  backupFiles: BackupFileGateway;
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
  /** 既定は IndexedDbQuestionRepository（indexedDB の DB `g-kentei-study:main`。4つのリポジトリで1つの接続を共有する） */
  questions?: QuestionRepository;
  /** 既定は IndexedDbEasyExplanationRepository */
  easyExplanations?: EasyExplanationRepository;
  /** 既定は IndexedDbLearningRecordRepository */
  learningRecords?: LearningRecordRepository;
  /** 既定は IndexedDbQuizSessionRepository */
  sessions?: QuizSessionRepository;
  /** 既定は IndexedDbMockExamRepository（演習と同じ sessions ストアに種類を分けて置く） */
  mockExams?: MockExamRepository;
  /** 既定は window.indexedDB（リポジトリをすべて渡したときは使わない） */
  indexedDB?: IDBFactory;
  /** 既定は BroadcastChannel（ほかのタブへの変更の通知） */
  broadcastChannel?: (name: string) => BroadcastChannelLike;
  /** 既定は LocalSettingsStore（localStorage `g-kentei-study:settings:v1`） */
  settings?: SettingsStore;
  /** 既定は BrowserBackupFileGateway（共有シート・ダウンロード・ファイルの選択） */
  backupFiles?: BackupFileGateway;
  clock?: Clock;
  ids?: IdGenerator;
  random?: Random;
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
  const storage = lazyIndexedDb(options, () => dataVersion.supersede());
  const questions = options.questions ?? new IndexedDbQuestionRepository(storage().db, { channel: storage().channel });
  const easyExplanations = options.easyExplanations ?? new IndexedDbEasyExplanationRepository(storage().db, { channel: storage().channel });
  const learningRecords = options.learningRecords ?? new IndexedDbLearningRecordRepository(storage().db, { channel: storage().channel });
  const sessions = options.sessions ?? new IndexedDbQuizSessionRepository(storage().db, { channel: storage().channel });
  const mockExams = options.mockExams ?? new IndexedDbMockExamRepository(storage().db, { channel: storage().channel });
  const settings = options.settings ?? new LocalSettingsStore(browserLocalStorage(), clock, { events: typeof window === 'undefined' ? undefined : window });
  // 変更操作（取り込み・回答・模試・ブックマーク・バックアップの読み込み）はサービスをまたいで1つずつ実行する（design.md 2.8）
  const serial = new SerialExecutor();
  const reader = options.pdfReader ?? new PdfJsReader(PDFJS_ASSETS_BASE);
  const ids = options.ids ?? new UuidGenerator();
  const random = options.random ?? new MathRandom();
  // 間隔をあけた復習の予定の決め方（演習の「復習の日が来た問題」とホームの今日の復習で同じものを使う。design.md 2.4）
  const review = new IntervalReviewPolicy(REVIEW_INTERVALS_DAYS, CONFIRM_AFTER_DAYS);
  return {
    textbookImport: new TextbookImportService(reader, questions, clock, serial),
    easyExplanations: new EasyExplanationService(easyExplanations, questions, clock, serial, random),
    quiz: new QuizService(questions, learningRecords, sessions, settings, clock, ids, random, serial, review),
    mockExam: new MockExamService(questions, learningRecords, mockExams, settings, clock, ids, random, serial),
    learning: new LearningService(questions, learningRecords, clock, serial, review),
    skippedRecords: new SkippedRecordsService(questions, learningRecords, sessions, mockExams),
    settings,
    backup: new BackupService(learningRecords, settings, clock, new JsonBackupSerializer(), serial),
    backupFiles: options.backupFiles ?? new BrowserBackupFileGateway(),
    clock,
    dataVersion,
    persistentStorage: options.persistentStorage ?? Promise.resolve(false),
  };
}

/** IndexedDB の接続と変更の通知（リポジトリで1つずつを共有する。どれも渡されていれば作らない） */
function lazyIndexedDb(options: CreateServicesOptions, onVersionChange: () => void): () => { db: Database; channel: BroadcastChangeChannel } {
  let shared: { db: Database; channel: BroadcastChangeChannel } | null = null;
  return () => {
    if (shared !== null) return shared;
    const factory = options.indexedDB ?? (typeof indexedDB === 'undefined' ? undefined : indexedDB);
    shared = {
      db: openAppDatabase(factory, onVersionChange),
      channel: new BroadcastChangeChannel(options.broadcastChannel ?? browserBroadcastChannel()),
    };
    return shared;
  };
}

/** localStorage（使えない・アクセスで例外になるブラウザでは null。設定は既定値で動く） */
function browserLocalStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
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
