import { AnswerMark } from '../../domain/learning/AnswerMark';
import type { QuestionId } from '../../domain/question/QuestionId';
import { CorruptDataError } from './errors';
import { asCorrupt, isRecord, parseDate, requireBoolean, requireString } from './fieldReaders';

/** IndexedDB の answerMarks のレコード（版2。design.md 3.3）。回答 ID・問題 ID・真偽値・時刻だけで、教材の文を持たない */
export interface AnswerMarkRecord {
  readonly answerId: string;
  readonly questionId: string;
  readonly unsure: boolean;
  /** 取り消した回答だけが持つ（true）。PR 32 で足した項目で、無ければ取り消していない（足しただけなので版は上げない） */
  readonly retracted?: true;
  readonly updatedAt: string;
}

export function answerMarkToRecord(mark: AnswerMark): AnswerMarkRecord {
  const record = { answerId: mark.answerId, questionId: mark.questionId, unsure: mark.unsure, updatedAt: mark.updatedAt.toISOString() };
  return mark.retracted ? { ...record, retracted: true } : record;
}

/** レコード → 印。形が違えば CorruptDataError（文言は項目の名前だけ） */
export function answerMarkFromRecord(raw: unknown): AnswerMark {
  if (!isRecord(raw)) throw new CorruptDataError('answerMark の形式が不正です');
  const path = 'answerMark';
  const snapshot = {
    answerId: requireString(raw, 'answerId', path),
    questionId: requireString(raw, 'questionId', path) as QuestionId,
    unsure: requireBoolean(raw, 'unsure', path),
    retracted: raw.retracted === undefined ? false : requireBoolean(raw, 'retracted', path),
    updatedAt: parseDate(raw, 'updatedAt', path),
  };
  return asCorrupt(path, () => AnswerMark.restore(snapshot));
}
