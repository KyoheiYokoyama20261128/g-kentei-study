import type { EasyExplanation } from './EasyExplanation';
import type { QuestionId } from './QuestionId';

/**
 * やさしい解説の保存（design.md 4.9）。実装は IndexedDbEasyExplanationRepository・InMemoryEasyExplanationRepository。
 * 保存データがアプリより新しい形式なら NewerDataVersionError、保存領域が使えなければ StorageUnavailableError
 */
export interface EasyExplanationRepository {
  /** すべて（問題 ID → やさしい解説）。壊れたレコードは読み飛ばす */
  findAll(): Promise<Map<QuestionId, EasyExplanation>>;
  /** 問題 ID ごとに置き換える（1つのトランザクション。ほかの問題のものは残す） */
  saveAll(explanations: readonly EasyExplanation[]): Promise<void>;
  /** すべて消す */
  deleteAll(): Promise<void>;
  /** 保存・削除のたびに（別のタブでの変更も）知らせる。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void;
}
