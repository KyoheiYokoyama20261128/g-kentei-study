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

/**
 * 本番の1問あたりの時間（100分・145問で約41秒）。学習診断（S12）で平均の所要時間と比べる（PR 21）
 */
export const EXAM_PACE_MS = (100 * 60_000) / 145;

/** 模試の準備（S9）で最初に選んでおく長さ（短いものから試せるように） */
export const DEFAULT_MOCK_EXAM_PRESET: MockExamPreset = MOCK_EXAM_PRESETS[0]!;

/** 残り時間の色を変えるしきい値（残り5分。design.md 5.3 S10） */
export const MOCK_EXAM_WARNING_MS = 5 * 60_000;

/** 模試の準備（S9）の得点の推移に並べる回数（新しいほうから。PR 23） */
export const MOCK_EXAM_TREND_POINTS = 10;

/** 得点の推移で、科目ごとの正答率をまとめる直近の回数（PR 23。1回の科目の問題が少なくてもぶれにくいように） */
export const MOCK_EXAM_TREND_RECENT = 5;

/**
 * 情報セキュリティマネジメント試験の模試の長さ（短い順。PR 35）。本番は60問・120分（科目A 48問・科目B 12問）で、短縮版も同じペース
 */
export const SG_MOCK_EXAM_PRESETS: readonly MockExamPreset[] = Object.freeze([
  Object.freeze({ questionCount: 15, timeLimitMs: 30 * 60_000 }),
  Object.freeze({ questionCount: 30, timeLimitMs: 60 * 60_000 }),
  Object.freeze({ questionCount: 60, timeLimitMs: 120 * 60_000 }),
]);

/** 情報セキュリティマネジメント試験の本番の1問あたりの時間（120分・60問で2分） */
export const SG_EXAM_PACE_MS = (120 * 60_000) / 60;
