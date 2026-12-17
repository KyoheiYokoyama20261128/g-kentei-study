import type { ImportedPack } from './ImportedPack';
import type { Question } from './Question';
import type { QuestionId } from './QuestionId';
import type { SubjectCode } from './SubjectCode';
import type { Textbook } from './Textbook';

/** 読み込めなかった（壊れた）問題のレコードの報告。科目が分かるものは科目ごと（取り込み直しを案内する。design.md 3.3） */
export interface SkippedQuestionsReport {
  readonly count: number;
  /** 壊れたレコードの科目（ID から分かったものだけ。並び順どおり） */
  readonly subjects: readonly SubjectCode[];
}

/**
 * 問題と取り込んだ冊の情報の保存（design.md 3.1）。実装は IndexedDbQuestionRepository・InMemoryQuestionRepository。
 * 保存データがアプリより新しい形式なら、どの操作も NewerDataVersionError、保存領域が使えなければ StorageUnavailableError
 */
export interface QuestionRepository {
  /** 取り込んだすべての問題（科目 → 番号の順）。900問・約1.9MB なので一度読んだらメモリに持つ */
  findAll(): Promise<Question[]>;
  findById(id: QuestionId): Promise<Question | null>;
  /** 見つからない ID は結果に入れない */
  findByIds(ids: readonly QuestionId[]): Promise<Map<QuestionId, Question>>;
  /** 取り込んだ冊の情報（科目の順） */
  listTextbooks(): Promise<Textbook[]>;
  /** 1冊分を1つのトランザクションで保存する。同じ ID の問題は置き換え、ほかの問題は残す。問題の科目は冊の科目と同じ */
  saveTextbook(textbook: Textbook, questions: readonly Question[]): Promise<void>;
  /** その科目の教材の問題と冊の情報を消す（追加した問題は消さない。学習記録は別のストアなので残る） */
  deleteTextbook(subject: SubjectCode): Promise<void>;
  /** 取り込んだ追加問題ファイルの情報（記号の数字の順。design.md 4.8） */
  listPacks(): Promise<ImportedPack[]>;
  /**
   * 追加問題ファイル1つ分を1つのトランザクションで保存する。そのファイルの記号の問題はすべて置き換える（今回保存しない問題は消す）。
   * 問題はその記号の追加した問題。記号をほかのファイル（別の packId）が使っている・同じファイルを前は別の記号で取り込んでいたら、
   * 何も保存せずに ValidationError
   */
  savePack(pack: ImportedPack, questions: readonly Question[]): Promise<void>;
  /** そのファイルの問題と情報を消す（学習記録は残る）。無ければ何もしない */
  deletePack(packId: string): Promise<void>;
  /** 読み込めなかったレコードがあれば、1回だけ報告する（画面に「読み込めない問題がありました」を出す） */
  takeSkippedReport(): Promise<SkippedQuestionsReport | null>;
  /** 保存・削除のたびに（別のタブでの変更も）知らせる。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void;
}
