import { MISTAKE_GRADUATION_STREAK, type LearningRecord } from '../../domain/learning/LearningRecord';
import type { NotebookEntry } from '../../domain/learning/LearningRecords';
import type { SubjectCode } from '../../domain/question/SubjectCode';

/** 間違いノート・ブックマーク（design.md 5.3 S8）とホームの「今日の復習」の表示用の文言 */

export type NotebookTab = 'mistakes' | 'bookmarks';

export const NOTEBOOK_TAB_NAMES: Readonly<Record<NotebookTab, string>> = { mistakes: '間違いノート', bookmarks: 'ブックマーク' };

/** URL の ?tab= からタブを決める（知らない値・無いときは間違いノート） */
export function notebookTabOf(param: string | null): NotebookTab {
  return param === 'bookmarks' ? 'bookmarks' : 'mistakes';
}

/** 間違いノートの行の「連続正解 1 / 2」（2回続けて正解すると外れる） */
export function streakText(record: Pick<LearningRecord, 'consecutiveCorrect'>): string {
  return `連続正解 ${Math.min(record.consecutiveCorrect(), MISTAKE_GRADUATION_STREAK)} / ${MISTAKE_GRADUATION_STREAK}`;
}

/** ブックマークの行の最後の回答（「○ 正解」「✗ 不正解」。答えていなければ「未回答」）。kind は色分け用 */
export function lastResult(record: Pick<LearningRecord, 'latest'>): { kind: 'correct' | 'wrong' | 'none'; text: string } {
  const latest = record.latest();
  if (latest === null) return { kind: 'none', text: '未回答' };
  return latest.isCorrect ? { kind: 'correct', text: '○ 正解' } : { kind: 'wrong', text: '✗ 不正解' };
}

/** 科目ごとの数（科目の順。0問の科目は入れない） */
export function countBySubject(entries: readonly NotebookEntry[], subjects: readonly SubjectCode[]): { subject: SubjectCode; count: number }[] {
  return subjects
    .map((subject) => ({ subject, count: entries.filter((e) => e.question.subject === subject).length }))
    .filter((c) => c.count > 0);
}
