import type { ChoiceKey } from '../../domain/question/ChoiceKey';
import { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import type { Difficulty } from '../../domain/question/Difficulty';
import type { QuestionId } from '../../domain/question/QuestionId';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import { quizCriteria, type QuizCategory, type QuizCriteria, type QuizOrder, type QuizSource, type QuizStatus } from '../../domain/quiz/QuizCriteria';
import { QuizSession, type RetryOrigin, type SessionResult, type TimeBox } from '../../domain/quiz/QuizSession';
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
  /**
   * 分野（科目と大分類）。学習診断の提案から始めた演習だけが中身を持つ（大分類の名前は取り込んだ問題のもの。端末の中だけに置き、
   * バックアップには入れない。design.md 3.3）。PR 14 で足した項目で、無いレコードは空として読む（足しただけなので版は上げない）。
   * 小分類（`minor`）は PR 25 で足した項目で、問題の詳細から始めた演習だけが持つ（無ければ大分類のすべて。版は上げない）
   */
  readonly categories: readonly { readonly subject: string; readonly major: string; readonly minor?: string }[];
  /**
   * 出どころ（`'all' | 'textbook' | 'added'`。design.md 4.8）。PR 17 で足した項目で、無いレコードは `'all'` として読む
   * （足しただけなので版は上げない）
   */
  readonly source: string;
}

export type SessionResultRecord =
  | { readonly kind: 'answered'; readonly answerId: string; readonly chosenKey: string; readonly isCorrect: boolean }
  | { readonly kind: 'skipped' };

/** 演習の種類（模試は 'mock'。MockExamMapper） */
export const PRACTICE_KIND = 'practice';

/**
 * IndexedDB の sessions のレコード（版1。design.md 3.3）。問題 ID・記号・時刻・数値だけで、問題の文を持たない
 * （学習診断から始めた演習の条件だけは大分類の名前を持つ）
 */
export interface QuizSessionRecord {
  readonly id: string;
  readonly kind: typeof PRACTICE_KIND;
  readonly criteria: QuizCriteriaRecord;
  /**
   * やり直しの演習の元（`{ sessionId, which: 'wrong' | 'skipped' }`）か null。
   * PR 8 で足した項目で、無いレコード（PR 7 の版で保存したもの）は null として読む（足しただけなので版は上げない）
   */
  readonly retryOf: { readonly sessionId: string; readonly which: string } | null;
  /**
   * 時間で区切る演習（「5分だけ解く」）の区切りと使った時間（ミリ秒）か null。PR 31 で足した項目で、
   * 無いレコードは null として読む（足しただけなので版は上げない）
   */
  readonly timeBox: { readonly limitMs: number; readonly spentMs: number } | null;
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
    categories: criteria.categories.map((c) => (c.minor === undefined ? { subject: c.subject, major: c.major } : { subject: c.subject, major: c.major, minor: c.minor })),
    source: criteria.source,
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
    categories: categoriesFromRaw(raw.categories, `${path}.categories`),
    // 項目が無ければ（PR 17 より前に保存したもの）すべて
    source: (raw.source === undefined ? 'all' : requireString(raw, 'source', path)) as QuizSource,
  };
  return asCorrupt(path, () => quizCriteria(params));
}

/** 分野の並び。項目が無ければ（PR 14 より前に保存したもの）空 */
function categoriesFromRaw(raw: unknown, path: string): QuizCategory[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new CorruptDataError(`${path} の形式が不正です`);
  return raw.map((item, i) => {
    if (!isRecord(item)) throw new CorruptDataError(`${path}[${i}] の形式が不正です`);
    const category = { subject: requireString(item, 'subject', `${path}[${i}]`) as SubjectCode, major: requireString(item, 'major', `${path}[${i}]`) };
    return item.minor === undefined ? category : { ...category, minor: requireString(item, 'minor', `${path}[${i}]`) };
  });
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

function timeBoxFromRaw(raw: unknown, path: string): TimeBox | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) throw new CorruptDataError(`${path} の形式が不正です`);
  return { limitMs: requireNumber(raw, 'limitMs', path), spentMs: requireNumber(raw, 'spentMs', path) };
}

export function sessionToRecord(session: QuizSession): QuizSessionRecord {
  return {
    id: session.id,
    kind: PRACTICE_KIND,
    criteria: criteriaToRecord(session.criteria),
    retryOf: session.retryOf === null ? null : { sessionId: session.retryOf.sessionId, which: session.retryOf.which },
    timeBox: session.timeBox === null ? null : { limitMs: session.timeBox.limitMs, spentMs: session.timeBox.spentMs },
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
    timeBox: timeBoxFromRaw(raw.timeBox, `${path}.timeBox`),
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
