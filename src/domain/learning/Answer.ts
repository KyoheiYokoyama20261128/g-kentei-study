import { isChoiceKey, type ChoiceKey } from '../question/ChoiceKey';
import type { Question } from '../question/Question';
import { QuestionId } from '../question/QuestionId';
import { ValidationError } from '../shared/errors';

/** 所要時間の上限（問題を開いたまま置いておいた時間で平均が崩れないよう、これで切る。design.md 2.4） */
export const ELAPSED_MAX_MS = 10 * 60_000;

/** どこで答えたか（模試は第3段階） */
export type AnswerMode = 'practice' | 'mock';

export interface AnswerSnapshot {
  readonly id: string;
  readonly questionId: QuestionId;
  /** 選んだ肢（教材の記号。表示の記号ではない） */
  readonly chosenKey: ChoiceKey;
  /** 答えたときの正誤（後で問題を取り込み直しても、そのときの結果を残す。design.md 8.2 Q13） */
  readonly isCorrect: boolean;
  readonly answeredAt: Date;
  readonly elapsedMs: number;
  readonly mode: AnswerMode;
  readonly sessionId: string | null;
}

function validDate(field: string, date: Date): Date {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) throw new ValidationError(field, `${field} が日時ではありません`);
  return new Date(date.getTime());
}

/** 所要時間を 0〜上限の整数に丸める（数でなければ 0） */
function clampElapsed(ms: number): number {
  if (!Number.isFinite(ms) || ms < 0) return 0;
  return Math.min(Math.round(ms), ELAPSED_MAX_MS);
}

/**
 * 1回の回答（不変。design.md 2.4）。記録は回答を足していくだけで、正答率・間違いノートなどはこの並びから導く
 */
export class Answer {
  private constructor(
    readonly id: string,
    readonly questionId: QuestionId,
    readonly chosenKey: ChoiceKey,
    readonly isCorrect: boolean,
    readonly answeredAt: Date,
    readonly elapsedMs: number,
    readonly mode: AnswerMode,
    readonly sessionId: string | null,
  ) {}

  /** 答えたときに作る。正誤は問題で決め、所要時間は 0〜上限に丸める */
  static create(params: {
    id: string;
    question: Question;
    chosenKey: ChoiceKey;
    now: Date;
    elapsedMs: number;
    mode: AnswerMode;
    sessionId: string | null;
  }): Answer {
    if (!isChoiceKey(params.chosenKey)) throw new ValidationError('chosenKey', '選んだ肢の記号が違います');
    return Answer.restore({
      id: params.id,
      questionId: params.question.id,
      chosenKey: params.chosenKey,
      isCorrect: params.question.isCorrect(params.chosenKey),
      answeredAt: params.now,
      elapsedMs: clampElapsed(params.elapsedMs),
      mode: params.mode,
      sessionId: params.sessionId,
    });
  }

  /** 保存した形から（検証する。合わなければ ValidationError） */
  static restore(snapshot: AnswerSnapshot): Answer {
    if (snapshot.id.trim() === '') throw new ValidationError('id', 'ID が空です');
    if (!isChoiceKey(snapshot.chosenKey)) throw new ValidationError('chosenKey', '選んだ肢の記号が違います');
    if (typeof snapshot.isCorrect !== 'boolean') throw new ValidationError('isCorrect', '正誤が真偽値ではありません');
    if (!Number.isInteger(snapshot.elapsedMs) || snapshot.elapsedMs < 0 || snapshot.elapsedMs > ELAPSED_MAX_MS) {
      throw new ValidationError('elapsedMs', `所要時間が範囲の外です（${snapshot.elapsedMs}）`);
    }
    if (snapshot.mode !== 'practice' && snapshot.mode !== 'mock') throw new ValidationError('mode', '答えた場所が違います');
    return new Answer(
      snapshot.id,
      QuestionId.parse(snapshot.questionId),
      snapshot.chosenKey,
      snapshot.isCorrect,
      validDate('answeredAt', snapshot.answeredAt),
      snapshot.elapsedMs,
      snapshot.mode,
      snapshot.sessionId,
    );
  }

  toSnapshot(): AnswerSnapshot {
    return {
      id: this.id,
      questionId: this.questionId,
      chosenKey: this.chosenKey,
      isCorrect: this.isCorrect,
      answeredAt: new Date(this.answeredAt.getTime()),
      elapsedMs: this.elapsedMs,
      mode: this.mode,
      sessionId: this.sessionId,
    };
  }
}

/** 回答を時刻の順に並べる（同じ時刻なら ID の順。並びが毎回同じになるように） */
export function compareAnswers(a: Answer, b: Answer): number {
  return a.answeredAt.getTime() - b.answeredAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
