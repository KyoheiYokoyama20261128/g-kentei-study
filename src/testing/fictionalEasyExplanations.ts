/**
 * 架空のやさしい解説ファイル（design.md 4.7・4.9）。やさしい解説の検証・取り込み・表示のテストと、通しのテストで使う。
 * **中身はすべて自作の架空の文**。教材の文は使わない（CLAUDE.md）。
 * ファイルにはせず、テストの中で文字列として作る（`*.gke.json` はリポジトリに置かない）
 */
import type { ChoiceKey } from '../domain/question/ChoiceKey';
import { EASY_EXPLANATION_FORMAT, EASY_EXPLANATION_SCHEMA_VERSION } from '../domain/question/easyExplanationFile';

export const FICTIONAL_EASY_FILE_ID = '3f9b2c1d-6a4e-4b7f-8c2d-1e5a9b0c7d43';

export interface FictionalEasyItem {
  readonly questionId: string;
  readonly correctKey: ChoiceKey;
}

/** 架空の1件（ファイルの形のまま） */
export function fictionalEasyItem({ questionId, correctKey }: FictionalEasyItem) {
  return {
    questionId,
    correctKey,
    body: `架空のやさしい解説（${questionId}）。架空の果物を数える手法を、お店のレジにたとえると分かりやすい。\n2段落目の架空の説明。`,
    point: `架空のひとことポイント（${questionId}）`,
    terms: [{ term: `架空の用語${questionId}`, meaning: '架空の用語の短い説明。' }],
  };
}

/** 架空のやさしい解説ファイルの中身（JSON にする前のオブジェクト） */
export function fictionalEasyFile(items: readonly FictionalEasyItem[], options: { fileId?: string; title?: string } = {}) {
  return {
    format: EASY_EXPLANATION_FORMAT,
    schemaVersion: EASY_EXPLANATION_SCHEMA_VERSION,
    fileId: options.fileId ?? FICTIONAL_EASY_FILE_ID,
    title: options.title ?? '架空のやさしい解説',
    createdAt: '2026-12-20T03:00:00.000Z',
    items: items.map(fictionalEasyItem),
  };
}

export function fictionalEasyFileText(items: readonly FictionalEasyItem[], options: { fileId?: string; title?: string } = {}): string {
  return JSON.stringify(fictionalEasyFile(items, options), null, 2);
}
