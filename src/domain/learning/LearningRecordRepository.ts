import type { QuestionId } from '../question/QuestionId';
import type { Answer } from './Answer';

/**
 * 学習記録（回答）の保存（design.md 3.1）。記録は回答を足していくだけ（書き換え・削除はしない）。
 * ブックマーク（第2段階）とバックアップの読み込みの置き換え（replaceAll）は、それぞれの PR で足す。
 * 保存データがアプリより新しい形式なら NewerDataVersionError、保存領域が使えなければ StorageUnavailableError
 */
export interface LearningRecordRepository {
  addAnswer(answer: Answer): Promise<void>;
  /** すべての回答（時刻の順）。数千件の想定なので全件で扱う */
  findAnswers(): Promise<Answer[]>;
  /** その問題の回答（時刻の順） */
  findAnswersOf(id: QuestionId): Promise<Answer[]>;
  /** 読み込めなかった（壊れた）回答のレコードの数を1回だけ報告する（以後は 0。ホームに「読み込めない記録がありました」を出す。design.md 3.3） */
  takeSkippedCount(): Promise<number>;
  /** 回答を足すたびに（別のタブでの変更も）知らせる。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void;
}
