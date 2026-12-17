import type { QuestionId } from '../question/QuestionId';
import { ValidationError } from '../shared/errors';
import { compareAnswers, type Answer } from './Answer';
import type { Bookmark } from './Bookmark';

/** 間違いノートから卒業する連続正解の数（最後に間違えた後に2回続けて正解したら卒業。design.md 2.4・8.2 Q7） */
export const MISTAKE_GRADUATION_STREAK = 2;

/**
 * 1問の回答の並び（時刻の順）とブックマークから導く状態（design.md 2.4）。保存はしない（回答とブックマークから毎回作る）
 */
export class LearningRecord {
  private constructor(
    readonly questionId: QuestionId,
    /** 時刻の順 */
    readonly answers: readonly Answer[],
    readonly bookmark: Bookmark | null,
  ) {}

  /** 回答を時刻の順に並べて持つ。ほかの問題の回答・ブックマークが混ざっていれば ValidationError */
  static of(questionId: QuestionId, answers: readonly Answer[], bookmark: Bookmark | null = null): LearningRecord {
    if (answers.some((a) => a.questionId !== questionId)) throw new ValidationError('answers', `ほかの問題の回答が混ざっています（${questionId}）`);
    if (bookmark !== null && bookmark.questionId !== questionId) {
      throw new ValidationError('bookmark', `ほかの問題のブックマークです（${questionId}）`);
    }
    return new LearningRecord(questionId, Object.freeze([...answers].sort(compareAnswers)), bookmark);
  }

  withAnswer(answer: Answer): LearningRecord {
    return LearningRecord.of(this.questionId, [...this.answers, answer], this.bookmark);
  }

  withBookmark(bookmark: Bookmark): LearningRecord {
    return LearningRecord.of(this.questionId, this.answers, bookmark);
  }

  isAnswered(): boolean {
    return this.answers.length > 0;
  }

  attemptCount(): number {
    return this.answers.length;
  }

  correctCount(): number {
    return this.answers.filter((a) => a.isCorrect).length;
  }

  latest(): Answer | null {
    return this.answers.at(-1) ?? null;
  }

  /** 最新の回答が正解か（科目の正答率に使う。design.md 8.2 Q12） */
  isLatestCorrect(): boolean {
    return this.latest()?.isCorrect ?? false;
  }

  /** 初めて答えた日時（今日の目標に使う） */
  firstAnsweredAt(): Date | null {
    const first = this.answers[0];
    return first === undefined ? null : new Date(first.answeredAt.getTime());
  }

  /** 最新から数えた連続正解の数 */
  consecutiveCorrect(): number {
    let count = 0;
    for (let i = this.answers.length - 1; i >= 0 && this.answers[i]!.isCorrect; i--) count++;
    return count;
  }

  /** 一度でも間違えたか */
  hasMistake(): boolean {
    return this.answers.some((a) => !a.isCorrect);
  }

  /**
   * 間違いノートに載っているか（design.md 2.4・8.2 Q7）: 一度でも間違え、最後に間違えた後の正解が2回未満。
   * 2回続けて正解したら卒業（同じ日の2回でもよい）。また間違えたら戻る
   */
  isInMistakeNotebook(): boolean {
    return this.hasMistake() && this.consecutiveCorrect() < MISTAKE_GRADUATION_STREAK;
  }

  /** ☆ が付いているか（外したブックマークは付いていない） */
  isBookmarked(): boolean {
    return this.bookmark?.bookmarked ?? false;
  }
}
