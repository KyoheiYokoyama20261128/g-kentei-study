import type { QuestionId } from '../question/QuestionId';
import type { Answer } from './Answer';
import type { AnswerMark } from './AnswerMark';
import type { Bookmark } from './Bookmark';

/** 学習記録の全部（バックアップの読み込みで置き換えるもの） */
export interface LearningRecordData {
  readonly answers: readonly Answer[];
  readonly bookmarks: readonly Bookmark[];
  readonly answerMarks: readonly AnswerMark[];
}

/**
 * 学習記録（回答とブックマーク・「自信なし」の印）の保存（design.md 3.1）。回答は足していくだけ（書き換え・削除はしない）。
 * ブックマークは問題ごとに1つ、「自信なし」の印は回答ごとに1つで、外しても消さずに false で残す。
 * 保存データがアプリより新しい形式なら NewerDataVersionError、保存領域が使えなければ StorageUnavailableError
 */
export interface LearningRecordRepository {
  addAnswer(answer: Answer): Promise<void>;
  /** まとめて足す（模試の終わり。1つのトランザクションで、知らせるのも1回。同じ ID の回答は置き換え） */
  addAnswers(answers: readonly Answer[]): Promise<void>;
  /** すべての回答（時刻の順。取り消したものは除く。PR 32）。数千件の想定なので全件で扱う */
  findAnswers(): Promise<Answer[]>;
  /** その問題の回答（時刻の順。取り消したものは除く） */
  findAnswersOf(id: QuestionId): Promise<Answer[]>;
  /** すべてのブックマーク（外したものも。問題 ID の順） */
  findBookmarks(): Promise<Bookmark[]>;
  /** ブックマークを保存する（同じ問題のものは置き換え） */
  saveBookmark(bookmark: Bookmark): Promise<void>;
  /** すべての「自信なし」・取り消しの印（外したものも。順は決めない） */
  findAnswerMarks(): Promise<AnswerMark[]>;
  /** 「自信なし」・取り消しの印を保存する（同じ回答のものは置き換え） */
  saveAnswerMark(mark: AnswerMark): Promise<void>;
  /**
   * すべての回答・ブックマーク・印を置き換える（バックアップの読み込み。design.md 3.7）。
   * 1つのトランザクションで行い、途中で失敗したら元のまま
   */
  replaceAll(data: LearningRecordData): Promise<void>;
  /** 読み込めなかった（壊れた）回答・ブックマーク・印のレコードの数を1回だけ報告する（以後は 0。ホームに「読み込めない記録がありました」を出す。design.md 3.3） */
  takeSkippedCount(): Promise<number>;
  /** 回答・ブックマーク・印を保存するたびに（別のタブでの変更も）知らせる。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void;
}
