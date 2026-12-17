import type { QuizSession } from './QuizSession';

/**
 * 演習のセッションの保存（design.md 3.1）。模試は MockExamRepository（同じ保存場所に種類を分けて置く）。
 * 保存データがアプリより新しい形式なら NewerDataVersionError、保存領域が使えなければ StorageUnavailableError
 */
export interface QuizSessionRepository {
  /** 途中の演習（終わっていないもの。最大1つ。複数あれば最後に更新したもの） */
  findActive(): Promise<QuizSession | null>;
  findById(id: string): Promise<QuizSession | null>;
  save(session: QuizSession): Promise<void>;
  /** 終わった演習を新しい順に keep 件だけ残す（途中の演習は消さない） */
  prune(keep: number): Promise<void>;
  /** 読み込めなかった（壊れた）演習のレコードのうち、まだ報告していないものの数（同じレコードは1回だけ数える。design.md 3.3） */
  takeSkippedCount(): Promise<number>;
  /** 保存・整理のたびに（別のタブでの変更も）知らせる。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void;
}
