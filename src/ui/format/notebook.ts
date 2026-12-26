import { MISTAKE_GRADUATION_STREAK, type LearningRecord } from '../../domain/learning/LearningRecord';
import type { NotebookEntry } from '../../domain/learning/LearningRecords';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import type { LocalDate } from '../../domain/shared/LocalDate';

/** 復習（design.md 5.3 S8。復習の日・間違いノート・ブックマーク）とホームの「今日の復習」の表示用の文言 */

export type NotebookTab = 'due' | 'mistakes' | 'bookmarks';

/** タブの並び（ホームの「今日の復習」の行も同じ順） */
export const NOTEBOOK_TABS: readonly NotebookTab[] = ['due', 'mistakes', 'bookmarks'];

export const NOTEBOOK_TAB_NAMES: Readonly<Record<NotebookTab, string>> = { due: '復習の日', mistakes: '間違いノート', bookmarks: 'ブックマーク' };

/** S8 のタブの名前の区切り（文字が大きいときは区切りでだけ折り返す。3つ並ぶので幅が狭い） */
export const NOTEBOOK_TAB_LABEL_PARTS: Readonly<Record<NotebookTab, readonly string[]>> = {
  due: ['復習の日'],
  mistakes: ['間違い', 'ノート'],
  bookmarks: ['ブック', 'マーク'],
};

/** ホームの「今日の復習」の行の名前（復習の日は略さずに） */
export const REVIEW_ROW_NAMES: Readonly<Record<NotebookTab, string>> = { ...NOTEBOOK_TAB_NAMES, due: '復習の日が来た問題' };

/** URL の ?tab= からタブを決める（知らない値・無いときは間違いノート） */
export function notebookTabOf(param: string | null): NotebookTab {
  return param === 'bookmarks' || param === 'due' ? param : 'mistakes';
}

/** 復習の日のタブの行の予定日（「予定日 今日」「予定日 3日前」） */
export function dueText(dueOn: LocalDate, today: LocalDate): string {
  const late = dueOn.daysBetween(today);
  return late <= 0 ? '予定日 今日' : `予定日 ${late}日前`;
}

/** 復習の日の決まり（「間違えた問題は翌日に…3・7・14・30日後へ延び…」）。間隔は src/config/reviewIntervals.ts */
export function reviewRuleText(intervals: readonly number[]): string {
  const [first, ...rest] = intervals;
  const firstText = first === 1 ? '翌日' : `${first}日後`;
  return rest.length === 0
    ? `間違えた問題は${firstText}に復習の日が来ます。予定日以降に正解すると外れます。`
    : `間違えた問題は${firstText}に復習の日が来ます。予定日以降に正解するたびに ${rest.join('・')}日後へ延び、最後まで正解すると外れます。`;
}

/** 「自信なし」の印の扱い（復習の日・間違いノートのタブの説明に続けて出す。design.md 2.4。PR 20） */
export const UNSURE_REVIEW_RULE = '「自信なし」で答えた正解も、間違えたときと同じに扱います。';

/** 一度も間違えていない問題の確認の決まり（復習の日のタブの説明に続けて出す。design.md 2.4。PR 28） */
export function confirmRuleText(afterDays: number): string {
  return `一度も間違えていない問題も、初めて正解した日の${afterDays}日後に1回だけ確認します。`;
}

/** 試験日に合わせた復習の日の決まり（復習の日のタブの説明に続けて出す。design.md 2.4。PR 18・PR 28） */
export function examDateRuleText(finalDays: number): string {
  return `試験日を設定していれば、間違えたことのある問題を試験の直前${finalDays}日にもう一度解けるよう、予定日を分けて早めます。`;
}

/** 間違いノートの行の「連続正解 1 / 2」（「自信なし」を付けずに2回続けて正解すると外れる） */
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
