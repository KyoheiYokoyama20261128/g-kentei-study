import type { SubjectCode } from '../question/SubjectCode';

/**
 * 「時間がかかった問題」とみなす所要時間（これより長いと時間がかかった。design.md 2.4・8.2 Q18）。
 * 本番の1問あたりの時間の約1.5倍。少し遅れただけの問題は入れず、迷った問題だけを残す。
 * - G検定: 本番は約41秒（100分・145問）
 * - 情報セキュリティマネジメント試験（PR 35）: 本番は60問・120分。科目A は約75秒、科目B（SG06。長い事例を読む）は約5分として考える
 */
export const SLOW_ANSWER_MS = 60_000;
export const SG_SLOW_ANSWER_MS = 120_000;
export const SG_CASE_SLOW_ANSWER_MS = 450_000;

/** その科目の問題の、時間がかかったとみなす所要時間 */
export function slowAnswerMsOf(subject: SubjectCode): number {
  if (subject === 'SG06') return SG_CASE_SLOW_ANSWER_MS;
  return subject.startsWith('SG') ? SG_SLOW_ANSWER_MS : SLOW_ANSWER_MS;
}
