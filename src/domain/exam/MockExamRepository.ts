import type { MockExam } from './MockExam';

/**
 * 模試の保存（design.md 3.1）。演習のセッションと同じ保存場所に、種類を分けて置く。
 * 終わった模試は結果の一覧に使うので消さない（1回で数 KB）。
 * 保存データがアプリより新しい形式なら NewerDataVersionError、保存領域が使えなければ StorageUnavailableError
 */
export interface MockExamRepository {
  /** 途中の模試（終わっていないもの。最大1つ。複数あれば最後に更新したもの） */
  findActive(): Promise<MockExam | null>;
  findById(id: string): Promise<MockExam | null>;
  /** 終わった模試（終わった日時の新しい順） */
  findFinished(): Promise<MockExam[]>;
  save(exam: MockExam): Promise<void>;
  /** 読み込めなかった（壊れた）模試のレコードのうち、まだ報告していないものの数（同じレコードは1回だけ数える） */
  takeSkippedCount(): Promise<number>;
  /** 保存のたびに（別のタブでの変更も）知らせる。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void;
}
