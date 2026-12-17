import type { QuestionId } from '../question/QuestionId';
import { ValidationError } from '../shared/errors';
import { compareAnswers, type Answer } from './Answer';

/**
 * 1問の回答の並び（時刻の順）と、そこから導く状態（design.md 2.4）。保存はしない（回答から毎回作る）。
 * 間違いノート・ブックマークは第2段階で足す
 */
export class LearningRecord {
  private constructor(
    readonly questionId: QuestionId,
    /** 時刻の順 */
    readonly answers: readonly Answer[],
  ) {}

  /** 回答を時刻の順に並べて持つ。ほかの問題の回答が混ざっていれば ValidationError */
  static of(questionId: QuestionId, answers: readonly Answer[]): LearningRecord {
    if (answers.some((a) => a.questionId !== questionId)) throw new ValidationError('answers', `ほかの問題の回答が混ざっています（${questionId}）`);
    return new LearningRecord(questionId, Object.freeze([...answers].sort(compareAnswers)));
  }

  withAnswer(answer: Answer): LearningRecord {
    return LearningRecord.of(this.questionId, [...this.answers, answer]);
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
}
