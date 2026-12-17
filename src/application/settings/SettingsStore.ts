import type { QuizCriteria } from '../../domain/quiz/QuizCriteria';

/** 文字の大きさ（html の data-font-size。tokens.css と同じ値） */
export const FONT_SIZES = ['standard', 'large', 'xlarge'] as const;
export type FontSize = (typeof FONT_SIZES)[number];

/**
 * 端末ごとの設定（design.md 2.8・3.5）。試験日（examDate）は第2段階（design.md 7章 #12）で足す
 */
export interface Settings {
  /** 選択肢をシャッフルするか（既定 true。design.md 8.2 Q4）。演習を始めたときに決め、途中では変えない */
  readonly shuffleChoices: boolean;
  readonly fontSize: FontSize;
  /** 出題条件（S2）で前回選んだもの */
  readonly lastCriteria: QuizCriteria | null;
}

export const DEFAULT_SETTINGS: Settings = Object.freeze({ shuffleChoices: true, fontSize: 'standard', lastCriteria: null });

export interface SettingsStore {
  /** いまの設定（変わるまで同じオブジェクトを返す。useSyncExternalStore でそのまま使える） */
  get(): Settings;
  /** 一部を変える。保存できなくても、この起動の間は変えた値を使う */
  update(changes: Partial<Settings>): void;
  /** 変わったら（別のタブでの変更も）知らせる。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void;
}
