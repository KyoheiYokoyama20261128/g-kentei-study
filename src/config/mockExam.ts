import type { MockExamPreset } from '../domain/exam/MockExam';

/**
 * 模試の調整できる定数（design.md 2.6・5.3 S9〜S11）
 */

/**
 * 選べる模試の長さ（短い順）。本番（オンライン）は145問程度・100分で、1問あたり約41秒。短縮版も同じペースにそろえる（要件）
 */
export const MOCK_EXAM_PRESETS: readonly MockExamPreset[] = Object.freeze([
  Object.freeze({ questionCount: 29, timeLimitMs: 20 * 60_000 }),
  Object.freeze({ questionCount: 58, timeLimitMs: 40 * 60_000 }),
  Object.freeze({ questionCount: 145, timeLimitMs: 100 * 60_000 }),
]);

/** 模試の準備（S9）で最初に選んでおく長さ（短いものから試せるように） */
export const DEFAULT_MOCK_EXAM_PRESET: MockExamPreset = MOCK_EXAM_PRESETS[0]!;

/** 残り時間の色を変えるしきい値（残り5分。design.md 5.3 S10） */
export const MOCK_EXAM_WARNING_MS = 5 * 60_000;
