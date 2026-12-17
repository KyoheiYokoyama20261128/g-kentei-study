import type { QuizCriteria } from '../../domain/quiz/QuizCriteria';
import type { LocalDate } from '../../domain/shared/LocalDate';

/** 文字の大きさ（html の data-font-size。tokens.css と同じ値） */
export const FONT_SIZES = ['standard', 'large', 'xlarge'] as const;
export type FontSize = (typeof FONT_SIZES)[number];

/**
 * 端末ごとの設定（design.md 2.8・3.5）
 */
export interface Settings {
  /** 選択肢をシャッフルするか（既定 true。design.md 8.2 Q4）。演習を始めたときに決め、途中では変えない */
  readonly shuffleChoices: boolean;
  readonly fontSize: FontSize;
  /** 試験日（端末ローカルの年月日。未設定は null）。ホームの「試験まで◯日・今日の目標」に使う（design.md 2.4） */
  readonly examDate: LocalDate | null;
  /** 出題条件（S2）で前回選んだもの */
  readonly lastCriteria: QuizCriteria | null;
  /** 最後にバックアップを書き出した日時（無ければ null。ホームの知らせに使う。端末ごとのものなのでバックアップには入れない。PR 18） */
  readonly lastBackupAt: Date | null;
}

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  shuffleChoices: true,
  fontSize: 'standard',
  examDate: null,
  lastCriteria: null,
  lastBackupAt: null,
});

export interface SettingsStore {
  /** いまの設定（変わるまで同じオブジェクトを返す。useSyncExternalStore でそのまま使える） */
  get(): Settings;
  /** 一部を変える。保存できなくても、この起動の間は変えた値を使う */
  update(changes: Partial<Settings>): void;
  /** 変わったら（別のタブでの変更も）知らせる。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void;
}
