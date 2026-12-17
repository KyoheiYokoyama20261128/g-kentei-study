import type { Answer } from '../learning/Answer';
import { isChoiceKey, type ChoiceKey } from '../question/ChoiceKey';
import type { ChoiceOrder } from '../question/ChoiceOrder';
import { QuestionId } from '../question/QuestionId';
import { DomainError, ValidationError } from '../shared/errors';
import { LocalDate } from '../shared/LocalDate';
import { quizCriteria, type QuizCriteria } from './QuizCriteria';

/** 位置ごとの結果。答えた（回答の ID・選んだ肢・正誤）か、とばした（記録しない。design.md 8.2 Q6） */
export type SessionResult =
  | { readonly kind: 'answered'; readonly answerId: string; readonly chosenKey: ChoiceKey; readonly isCorrect: boolean }
  | { readonly kind: 'skipped' };

/** やり直しの演習の元（結果の画面の「間違えた問題をもう一度」「とばした問題を解く」） */
export interface RetryOrigin {
  readonly sessionId: string;
  readonly which: 'wrong' | 'skipped';
}

export interface QuizSessionSnapshot {
  readonly id: string;
  readonly criteria: QuizCriteria;
  /** やり直しの演習なら元の演習（「続きから」のカードに条件の代わりに出す）。条件から始めたら null */
  readonly retryOf: RetryOrigin | null;
  readonly questionIds: readonly QuestionId[];
  readonly choiceOrders: readonly ChoiceOrder[];
  readonly results: readonly (SessionResult | null)[];
  readonly position: number;
  readonly startedAt: Date;
  readonly updatedAt: Date;
  readonly finishedAt: Date | null;
}

export interface SessionProgress {
  readonly total: number;
  readonly answered: number;
  readonly correct: number;
  readonly skipped: number;
}

function validDate(field: string, date: Date): Date {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) throw new ValidationError(field, `${field} が日時ではありません`);
  return new Date(date.getTime());
}

function validResult(result: SessionResult | null, index: number): SessionResult | null {
  if (result === null) return null;
  if (result.kind === 'skipped') return Object.freeze({ kind: 'skipped' });
  if (result.kind === 'answered' && result.answerId.trim() !== '' && isChoiceKey(result.chosenKey) && typeof result.isCorrect === 'boolean') {
    return Object.freeze({ kind: 'answered', answerId: result.answerId, chosenKey: result.chosenKey, isCorrect: result.isCorrect });
  }
  throw new ValidationError('results', `${index + 1}問目の結果の形が違います`);
}

function validRetryOrigin(origin: RetryOrigin | null): RetryOrigin | null {
  if (origin === null) return null;
  if (origin.sessionId.trim() === '' || (origin.which !== 'wrong' && origin.which !== 'skipped')) {
    throw new ValidationError('retryOf', 'やり直しの元の形が違います');
  }
  return Object.freeze({ sessionId: origin.sessionId, which: origin.which });
}

/**
 * 演習のセッション（出題の順・選択肢の表示の順・位置ごとの結果・いまの位置。design.md 2.5）。
 * 不変で、操作は新しいセッションを返す。答えるたびに保存し、閉じても続きから再開できる
 */
export class QuizSession {
  private constructor(
    readonly id: string,
    /** 始めたときの条件（「続きから」のカードに出す） */
    readonly criteria: QuizCriteria,
    /** やり直しの演習なら元の演習。条件から始めたら null */
    readonly retryOf: RetryOrigin | null,
    /** 始めたときに決めた出題の順 */
    readonly questionIds: readonly QuestionId[],
    /** 問題ごとの選択肢の表示の順（始めたときに決める。再開しても同じ順） */
    readonly choiceOrders: readonly ChoiceOrder[],
    readonly results: readonly (SessionResult | null)[],
    /** いま出している位置（終わった後は最後の位置のまま） */
    readonly position: number,
    readonly startedAt: Date,
    readonly updatedAt: Date,
    readonly finishedAt: Date | null,
  ) {}

  /** 始める。問題が0問なら ValidationError */
  static start(params: {
    id: string;
    criteria: QuizCriteria;
    retryOf?: RetryOrigin | null;
    questionIds: readonly QuestionId[];
    choiceOrders: readonly ChoiceOrder[];
    now: Date;
  }): QuizSession {
    return QuizSession.restore({
      ...params,
      retryOf: params.retryOf ?? null,
      results: params.questionIds.map(() => null),
      position: 0,
      startedAt: params.now,
      updatedAt: params.now,
      finishedAt: null,
    });
  }

  /** 保存した形から（検証する。合わなければ ValidationError） */
  static restore(snapshot: QuizSessionSnapshot): QuizSession {
    if (snapshot.id.trim() === '') throw new ValidationError('id', 'ID が空です');
    const total = snapshot.questionIds.length;
    if (total === 0) throw new ValidationError('questionIds', '条件に合う問題がありません');
    if (new Set(snapshot.questionIds).size !== total) throw new ValidationError('questionIds', '同じ問題が2回入っています');
    if (snapshot.choiceOrders.length !== total) throw new ValidationError('choiceOrders', '選択肢の順の数が問題の数と合いません');
    if (snapshot.results.length !== total) throw new ValidationError('results', '結果の数が問題の数と合いません');
    if (!Number.isInteger(snapshot.position) || snapshot.position < 0 || snapshot.position >= total) {
      throw new ValidationError('position', `位置が範囲の外です（${snapshot.position}）`);
    }
    return new QuizSession(
      snapshot.id,
      quizCriteria(snapshot.criteria),
      validRetryOrigin(snapshot.retryOf),
      Object.freeze(snapshot.questionIds.map((id) => QuestionId.parse(id))),
      Object.freeze([...snapshot.choiceOrders]),
      Object.freeze(snapshot.results.map(validResult)),
      snapshot.position,
      validDate('startedAt', snapshot.startedAt),
      validDate('updatedAt', snapshot.updatedAt),
      snapshot.finishedAt === null ? null : validDate('finishedAt', snapshot.finishedAt),
    );
  }

  currentId(): QuestionId {
    return this.questionIds[this.position]!;
  }

  currentOrder(): ChoiceOrder {
    return this.choiceOrders[this.position]!;
  }

  /** いまの位置の結果（答え済みなら、再開したときも解説の状態で出す） */
  currentResult(): SessionResult | null {
    return this.results[this.position] ?? null;
  }

  isFinished(): boolean {
    return this.finishedAt !== null;
  }

  /** その日（端末ローカルの日付）に始めた今日のメニューか（ホームで今日のメニューのカードを出さず、続きからで続ける。PR 18） */
  isTodayMenuStartedOn(today: LocalDate): boolean {
    return this.criteria.status === 'today' && LocalDate.fromDate(this.startedAt).equals(today);
  }

  /** 最後の位置か（画面の［次へ］が［結果を見る］になる） */
  isLast(): boolean {
    return this.position === this.questionIds.length - 1;
  }

  /** いまの位置に回答の結果を入れる。終わっている・答え済み・違う問題の回答なら DomainError（答えは変えられない） */
  answer(answer: Answer, now: Date): QuizSession {
    this.assertOpen();
    if (this.currentResult() !== null) throw new DomainError('この問題にはもう答えています');
    if (answer.questionId !== this.currentId()) throw new DomainError('いまの問題と違う問題の回答です');
    return this.with({
      results: this.replaceResult({ kind: 'answered', answerId: answer.id, chosenKey: answer.chosenKey, isCorrect: answer.isCorrect }),
      updatedAt: now,
    });
  }

  /** 答えずに次へ（記録しない。design.md 8.2 Q6）。最後の問題なら終わる。答えた問題はとばせない */
  skip(now: Date): QuizSession {
    this.assertOpen();
    if (this.currentResult() !== null) throw new DomainError('答えた問題はとばせません');
    return this.with({ results: this.replaceResult({ kind: 'skipped' }), updatedAt: now }).advance(now);
  }

  /** 答えた後に次の問題へ。最後の問題なら終わる。答えていなければ DomainError（答えないで進むのは skip） */
  next(now: Date): QuizSession {
    this.assertOpen();
    if (this.currentResult() === null) throw new DomainError('答えてから次へ進みます');
    return this.advance(now);
  }

  /** 途中で終わりにする（新しい演習を始めたとき。答えた分は回答として記録済み） */
  finish(now: Date): QuizSession {
    if (this.isFinished()) return this;
    return this.with({ updatedAt: now, finishedAt: now });
  }

  progress(): SessionProgress {
    const answered = this.results.filter((r) => r?.kind === 'answered');
    return {
      total: this.questionIds.length,
      answered: answered.length,
      correct: answered.filter((r) => r?.kind === 'answered' && r.isCorrect).length,
      skipped: this.results.filter((r) => r?.kind === 'skipped').length,
    };
  }

  /** とばした問題（結果の画面の「とばした問題を解く」） */
  skippedIds(): QuestionId[] {
    return this.questionIds.filter((_, i) => this.results[i]?.kind === 'skipped');
  }

  /** 間違えた問題（結果の画面の「間違えた問題をもう一度」） */
  wrongIds(): QuestionId[] {
    return this.questionIds.filter((_, i) => {
      const result = this.results[i];
      return result?.kind === 'answered' && !result.isCorrect;
    });
  }

  toSnapshot(): QuizSessionSnapshot {
    return {
      id: this.id,
      criteria: this.criteria,
      retryOf: this.retryOf,
      questionIds: [...this.questionIds],
      choiceOrders: [...this.choiceOrders],
      results: [...this.results],
      position: this.position,
      startedAt: new Date(this.startedAt.getTime()),
      updatedAt: new Date(this.updatedAt.getTime()),
      finishedAt: this.finishedAt === null ? null : new Date(this.finishedAt.getTime()),
    };
  }

  private advance(now: Date): QuizSession {
    if (this.isLast()) return this.with({ updatedAt: now, finishedAt: now });
    return this.with({ position: this.position + 1, updatedAt: now });
  }

  private assertOpen(): void {
    if (this.isFinished()) throw new DomainError('終わった演習です');
  }

  private replaceResult(result: SessionResult): (SessionResult | null)[] {
    return this.results.map((r, i) => (i === this.position ? result : r));
  }

  private with(changes: Partial<QuizSessionSnapshot>): QuizSession {
    return QuizSession.restore({ ...this.toSnapshot(), ...changes });
  }
}
