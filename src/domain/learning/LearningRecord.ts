import type { QuestionId } from '../question/QuestionId';
import { ValidationError } from '../shared/errors';
import { compareAnswers, type Answer } from './Answer';
import { latestMarks, type AnswerMark } from './AnswerMark';
import type { Bookmark } from './Bookmark';

/** 間違いノートから卒業する連続正解の数（最後に間違えた後に2回続けて正解したら卒業。design.md 2.4・8.2 Q7） */
export const MISTAKE_GRADUATION_STREAK = 2;

/**
 * 「時間がかかった問題」とみなす所要時間（これより長いと時間がかかった。design.md 2.4・8.2。PR 21）。
 * 本番は1問あたり約41秒（100分・145問）で、その約1.5倍。少し遅れただけの問題は入れず、迷った問題だけを残す
 */
export const SLOW_ANSWER_MS = 60_000;

/**
 * 1問の回答の並び（時刻の順）とブックマーク・「自信なし」の印から導く状態（design.md 2.4）。保存はしない（毎回作る）。
 * 「自信なし」の印を付けた正解は、間違いノート・復習では間違いと同じに扱う（正答率では正解のまま。PR 20）
 */
export class LearningRecord {
  private constructor(
    readonly questionId: QuestionId,
    /** 時刻の順 */
    readonly answers: readonly Answer[],
    readonly bookmark: Bookmark | null,
    /** 回答の ID → その回答の「自信なし」の印（後から更新したもの） */
    private readonly marks: ReadonlyMap<string, AnswerMark>,
  ) {}

  /**
   * 回答を時刻の順に並べて持つ。ほかの問題の回答・ブックマーク・印が混ざっていれば ValidationError。
   * 同じ回答の印が2つあれば後から更新したもの
   */
  static of(questionId: QuestionId, answers: readonly Answer[], bookmark: Bookmark | null = null, marks: readonly AnswerMark[] = []): LearningRecord {
    if (answers.some((a) => a.questionId !== questionId)) throw new ValidationError('answers', `ほかの問題の回答が混ざっています（${questionId}）`);
    if (bookmark !== null && bookmark.questionId !== questionId) {
      throw new ValidationError('bookmark', `ほかの問題のブックマークです（${questionId}）`);
    }
    if (marks.some((m) => m.questionId !== questionId)) throw new ValidationError('marks', `ほかの問題の印が混ざっています（${questionId}）`);
    return new LearningRecord(questionId, Object.freeze([...answers].sort(compareAnswers)), bookmark, latestMarks(marks));
  }

  withAnswer(answer: Answer): LearningRecord {
    return LearningRecord.of(this.questionId, [...this.answers, answer], this.bookmark, [...this.marks.values()]);
  }

  withBookmark(bookmark: Bookmark): LearningRecord {
    return LearningRecord.of(this.questionId, this.answers, bookmark, [...this.marks.values()]);
  }

  withMark(mark: AnswerMark): LearningRecord {
    return LearningRecord.of(this.questionId, this.answers, this.bookmark, [...this.marks.values(), mark]);
  }

  /** その回答に「自信なし」の印が付いているか（外した印・印の無い回答は付いていない） */
  isUnsure(answerId: string): boolean {
    return this.marks.get(answerId)?.unsure ?? false;
  }

  /** 自信をもって正解したか（正解で、「自信なし」の印が無い）。間違いノート・復習はこれで数える */
  isConfidentlyCorrect(answer: Answer): boolean {
    return answer.isCorrect && !this.isUnsure(answer.id);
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

  /** 最新から数えた連続正解の数（「自信なし」の印を付けた正解は数えず、そこで途切れる） */
  consecutiveCorrect(): number {
    let count = 0;
    for (let i = this.answers.length - 1; i >= 0 && this.isConfidentlyCorrect(this.answers[i]!); i--) count++;
    return count;
  }

  /** 一度でも間違えたか、「自信なし」の印を付けて答えたか */
  hasMistake(): boolean {
    return this.answers.some((a) => !this.isConfidentlyCorrect(a));
  }

  /**
   * 間違いノートに載っているか（design.md 2.4・8.2 Q7）: 一度でも間違え（「自信なし」の正解を含む）、その後の自信ありの正解が2回未満。
   * 2回続けて自信ありで正解したら卒業（同じ日の2回でもよい）。また間違えたら（自信なしで答えたら）戻る
   */
  isInMistakeNotebook(): boolean {
    return this.hasMistake() && this.consecutiveCorrect() < MISTAKE_GRADUATION_STREAK;
  }

  /**
   * 時間がかかった問題か（PR 21）: 最新の回答が正解で、所要時間が SLOW_ANSWER_MS より長い。
   * 間違えた問題は間違いノートに入るので入れない。次に速く正解すれば外れ、間違えても外れる（間違いノートへ）
   */
  isSlowCorrect(): boolean {
    const latest = this.latest();
    return latest !== null && latest.isCorrect && latest.elapsedMs > SLOW_ANSWER_MS;
  }

  /** すべての回答の所要時間の合計（ミリ秒。学習診断の平均に使う） */
  totalElapsedMs(): number {
    return this.answers.reduce((sum, a) => sum + a.elapsedMs, 0);
  }

  /** ☆ が付いているか（外したブックマークは付いていない） */
  isBookmarked(): boolean {
    return this.bookmark?.bookmarked ?? false;
  }
}
