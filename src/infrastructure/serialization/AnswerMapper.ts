import { Answer, type AnswerMode } from '../../domain/learning/Answer';
import type { ChoiceKey } from '../../domain/question/ChoiceKey';
import type { QuestionId } from '../../domain/question/QuestionId';
import { CorruptDataError } from './errors';
import { asCorrupt, isRecord, parseDate, requireBoolean, requireNumber, requireString, requireStringOrNull } from './fieldReaders';

/** IndexedDB の answers のレコード（版1。design.md 3.3）。問題 ID・記号・時刻・数値だけで、教材の文を持たない */
export interface AnswerRecord {
  readonly id: string;
  readonly questionId: string;
  readonly chosenKey: string;
  readonly isCorrect: boolean;
  readonly answeredAt: string;
  readonly elapsedMs: number;
  readonly mode: string;
  readonly sessionId: string | null;
}

export function answerToRecord(answer: Answer): AnswerRecord {
  return {
    id: answer.id,
    questionId: answer.questionId,
    chosenKey: answer.chosenKey,
    isCorrect: answer.isCorrect,
    answeredAt: answer.answeredAt.toISOString(),
    elapsedMs: answer.elapsedMs,
    mode: answer.mode,
    sessionId: answer.sessionId,
  };
}

/** レコード → 回答。形が違えば CorruptDataError（文言は項目の名前だけ） */
export function answerFromRecord(raw: unknown): Answer {
  if (!isRecord(raw)) throw new CorruptDataError('answer の形式が不正です');
  const path = 'answer';
  const snapshot = {
    id: requireString(raw, 'id', path),
    questionId: requireString(raw, 'questionId', path) as QuestionId,
    chosenKey: requireString(raw, 'chosenKey', path) as ChoiceKey,
    isCorrect: requireBoolean(raw, 'isCorrect', path),
    answeredAt: parseDate(raw, 'answeredAt', path),
    elapsedMs: requireNumber(raw, 'elapsedMs', path),
    mode: requireString(raw, 'mode', path) as AnswerMode,
    sessionId: requireStringOrNull(raw, 'sessionId', path),
  };
  return asCorrupt(path, () => Answer.restore(snapshot));
}
