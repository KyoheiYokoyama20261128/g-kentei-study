/**
 * 取り込みの検証で見つけた問題点の種類（design.md 4.4）。
 * 日本語の文言は ui/format で付ける。**問題点に教材の文は入れない**（番号と種類だけ。CLAUDE.md）
 */

/** 冊の単位の問題点 */
export type BookIssue =
  | { readonly kind: 'subject-unknown' }
  | { readonly kind: 'no-questions' }
  | { readonly kind: 'missing-number'; readonly number: number }
  | { readonly kind: 'duplicate-number'; readonly number: number }
  | { readonly kind: 'count-mismatch'; readonly found: number };

export type BookIssueKind = BookIssue['kind'];

/** 問題の単位の問題点（1つでもあれば、その問題は保存しない） */
export const QUESTION_PROBLEM_KINDS = [
  'category-unreadable',
  'stem-missing',
  'choice-count',
  'explanation-count',
  'overall-missing',
  'answer-missing',
  'answer-block-count',
  'correct-mark-count',
  'answer-mismatch',
  'duplicate-number',
  'invalid-question',
] as const;

export type QuestionProblemKind = (typeof QUESTION_PROBLEM_KINDS)[number];

export interface QuestionProblem {
  readonly number: number;
  readonly kind: QuestionProblemKind;
}

/** 参考（保存は止めない） */
export type ReportNote =
  | { readonly kind: 'difficulty-distribution' }
  | { readonly kind: 'category-distribution' }
  | { readonly kind: 'syllabus-missing'; readonly number: number }
  | { readonly kind: 'answer-block-position'; readonly number: number };

export type ReportNoteKind = ReportNote['kind'];
