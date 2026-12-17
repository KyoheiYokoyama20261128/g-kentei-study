import type { ChoiceKey } from '../../domain/question/ChoiceKey';
import { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import type { Difficulty } from '../../domain/question/Difficulty';
import type { QuestionId } from '../../domain/question/QuestionId';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import { quizCriteria, type QuizCriteria, type QuizOrder, type QuizStatus } from '../../domain/quiz/QuizCriteria';
import { QuizSession, type RetryOrigin, type SessionResult } from '../../domain/quiz/QuizSession';
import { CorruptDataError } from './errors';
import {
  asCorrupt,
  isRecord,
  parseDate,
  parseDateOrNull,
  requireArray,
  requireBoolean,
  requireNumber,
  requireNumberOrNull,
  requireString,
  requireStringArray,
} from './fieldReaders';

/** 出題条件の保存形式（セッションと設定の lastCriteria で同じ形） */
export interface QuizCriteriaRecord {
  readonly subjects: readonly string[];
  readonly difficulties: readonly string[];
  readonly status: string;
  readonly order: string;
  readonly limit: number | null;
}

export type SessionResultRecord =
  | { readonly kind: 'answered'; readonly answerId: string; readonly chosenKey: string; readonly isCorrect: boolean }
  | { readonly kind: 'skipped' };

/** 演習の種類（模試は 'mock'。MockExamMapper） */
export const PRACTICE_KIND = 'practice';

/** IndexedDB の sessions のレコード（版1。design.md 3.3）。問題 ID・記号・時刻・数値だけで、教材の文を持たない */
export interface QuizSessionRecord {
  readonly id: string;
  readonly kind: typeof PRACTICE_KIND;
  readonly criteria: QuizCriteriaRecord;
  /**
   * やり直しの演習の元（`{ sessionId, which: 'wrong' | 'skipped' }`）か null。
   * PR 8 で足した項目で、無いレコード（PR 7 の版で保存したもの）は null として読む（足しただけなので版は上げない）
   */
  readonly retryOf: { readonly sessionId: string; readonly which: string } | null;
  readonly questionIds: readonly string[];
  /** 問題ごとの選択肢の表示の順（"cabd"） */
  readonly choiceOrders: readonly string[];
  readonly results: readonly (SessionResultRecord | null)[];
  readonly position: number;
  readonly startedAt: string;
  readonly updatedAt: string;
  readonly finishedAt: string | null;
}

export function criteriaToRecord(criteria: QuizCriteria): QuizCriteriaRecord {
  return {
    subjects: [...criteria.subjects],
    difficulties: [...criteria.difficulties],
    status: criteria.status,
    order: criteria.order,
    limit: criteria.limit,
  };
}

/** 未検証の値 → 出題条件。形が違えば CorruptDataError（path はエラーメッセージ用） */
export function criteriaFromRaw(raw: unknown, path: string): QuizCriteria {
  if (!isRecord(raw)) throw new CorruptDataError(`${path} の形式が不正です`);
  const params = {
    subjects: requireStringArray(raw, 'subjects', path) as SubjectCode[],
    difficulties: requireStringArray(raw, 'difficulties', path) as Difficulty[],
    status: requireString(raw, 'status', path) as QuizStatus,
    order: requireString(raw, 'order', path) as QuizOrder,
    limit: requireNumberOrNull(raw, 'limit', path),
  };
  return asCorrupt(path, () => quizCriteria(params));
}

function resultToRecord(result: SessionResult | null): SessionResultRecord | null {
  if (result === null) return null;
  if (result.kind === 'skipped') return { kind: 'skipped' };
  return { kind: 'answered', answerId: result.answerId, chosenKey: result.chosenKey, isCorrect: result.isCorrect };
}

function resultFromRaw(raw: unknown, path: string): SessionResult | null {
  if (raw === null) return null;
  if (!isRecord(raw)) throw new CorruptDataError(`${path} の形式が不正です`);
  const kind = requireString(raw, 'kind', path);
  if (kind === 'skipped') return { kind: 'skipped' };
  if (kind !== 'answered') throw new CorruptDataError(`${path}.kind が不正です`);
  return {
    kind: 'answered',
    answerId: requireString(raw, 'answerId', path),
    chosenKey: requireString(raw, 'chosenKey', path) as ChoiceKey,
    isCorrect: requireBoolean(raw, 'isCorrect', path),
  };
}

function retryOriginFromRaw(raw: unknown, path: string): RetryOrigin | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) throw new CorruptDataError(`${path} の形式が不正です`);
  return { sessionId: requireString(raw, 'sessionId', path), which: requireString(raw, 'which', path) as RetryOrigin['which'] };
}

export function sessionToRecord(session: QuizSession): QuizSessionRecord {
  return {
    id: session.id,
    kind: PRACTICE_KIND,
    criteria: criteriaToRecord(session.criteria),
    retryOf: session.retryOf === null ? null : { sessionId: session.retryOf.sessionId, which: session.retryOf.which },
    questionIds: [...session.questionIds],
    choiceOrders: session.choiceOrders.map((order) => order.toString()),
    results: session.results.map(resultToRecord),
    position: session.position,
    startedAt: session.startedAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
    finishedAt: session.finishedAt === null ? null : session.finishedAt.toISOString(),
  };
}

/** レコード → 演習のセッション。形が違えば CorruptDataError（文言は項目の名前だけ） */
export function sessionFromRecord(raw: unknown): QuizSession {
  if (!isRecord(raw)) throw new CorruptDataError('session の形式が不正です');
  const path = 'session';
  if (requireString(raw, 'kind', path) !== PRACTICE_KIND) throw new CorruptDataError(`${path}.kind が不正です`);
  const snapshot = {
    id: requireString(raw, 'id', path),
    criteria: criteriaFromRaw(raw.criteria, `${path}.criteria`),
    retryOf: retryOriginFromRaw(raw.retryOf, `${path}.retryOf`),
    questionIds: requireStringArray(raw, 'questionIds', path) as QuestionId[],
    choiceOrders: requireStringArray(raw, 'choiceOrders', path).map((text) => asCorrupt(path, () => ChoiceOrder.parse(text))),
    results: requireArray(raw, 'results', path).map((r, i) => resultFromRaw(r, `${path}.results[${i}]`)),
    position: requireNumber(raw, 'position', path),
    startedAt: parseDate(raw, 'startedAt', path),
    updatedAt: parseDate(raw, 'updatedAt', path),
    finishedAt: parseDateOrNull(raw, 'finishedAt', path),
  };
  return asCorrupt(path, () => QuizSession.restore(snapshot));
}
