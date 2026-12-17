import { DIFFICULTIES, isDifficulty, type Difficulty } from '../question/Difficulty';
import { SUBJECT_CODES, isSubjectCode, type SubjectCode } from '../question/SubjectCode';
import { ValidationError } from '../shared/errors';

/** 対象: すべて・未回答だけ・間違いノート・ブックマーク（第3段階で 'due' を足す） */
export const QUIZ_STATUSES = ['all', 'unanswered', 'mistakes', 'bookmarked'] as const;
export type QuizStatus = (typeof QUIZ_STATUSES)[number];

/** 順番どおり（科目 → 番号）／シャッフル */
export const QUIZ_ORDERS = ['sequential', 'shuffled'] as const;
export type QuizOrder = (typeof QUIZ_ORDERS)[number];

/** 出題条件（design.md 2.5）。作るときに確かめ、科目・難易度は重複を除いて決まった順に並べる */
export interface QuizCriteria {
  /** 空ならすべての科目（取り込んだもの） */
  readonly subjects: readonly SubjectCode[];
  /** 空ならすべての難易度 */
  readonly difficulties: readonly Difficulty[];
  readonly status: QuizStatus;
  readonly order: QuizOrder;
  /** 問題数（null はすべて） */
  readonly limit: number | null;
}

/** 出題条件を確かめて作る。合わなければ ValidationError */
export function quizCriteria(params: QuizCriteria): QuizCriteria {
  for (const subject of params.subjects) {
    if (!isSubjectCode(subject)) throw new ValidationError('subjects', `科目コードが違います（${String(subject)}）`);
  }
  for (const difficulty of params.difficulties) {
    if (!isDifficulty(difficulty)) throw new ValidationError('difficulties', `難易度が違います（${String(difficulty)}）`);
  }
  if (!(QUIZ_STATUSES as readonly string[]).includes(params.status)) throw new ValidationError('status', `対象が違います（${String(params.status)}）`);
  if (!(QUIZ_ORDERS as readonly string[]).includes(params.order)) throw new ValidationError('order', `順番が違います（${String(params.order)}）`);
  if (params.limit !== null && (!Number.isInteger(params.limit) || params.limit < 1)) {
    throw new ValidationError('limit', `問題数は1以上の整数です（${params.limit}）`);
  }
  return Object.freeze({
    subjects: Object.freeze(SUBJECT_CODES.filter((s) => params.subjects.includes(s))),
    difficulties: Object.freeze(DIFFICULTIES.filter((d) => params.difficulties.includes(d))),
    status: params.status,
    order: params.order,
    limit: params.limit,
  });
}

/**
 * ホームの「すぐに解く」の条件（design.md 5.3 S1）: 全科目の未回答から順番どおりに limit 問（続きの未回答から出る）。
 * 未回答が無ければ、全科目からシャッフルで limit 問
 */
export function quickStartCriteria(unansweredCount: number, limit: number): QuizCriteria {
  return quizCriteria(
    unansweredCount > 0
      ? { subjects: [], difficulties: [], status: 'unanswered', order: 'sequential', limit }
      : { subjects: [], difficulties: [], status: 'all', order: 'shuffled', limit },
  );
}
