import type { StudyCalendar, StudyDay } from '../../domain/learning/StudyCalendar';
import type { LocalDate } from '../../domain/shared/LocalDate';

/** 学習カレンダー（design.md 5.3 S1・S13。PR 19）の表示用の文言 */

const WEEKDAY_NAMES = ['日', '月', '火', '水', '木', '金', '土'] as const;

/** 曜日の1文字（0=日曜） */
export function weekdayName(dayOfWeek: number): string {
  return WEEKDAY_NAMES[dayOfWeek] ?? '';
}

/** ホームのカードの1行（「5日連続・今日 12問」「4日連続・今日はまだです」「今日はまだ解いていません」「まだ記録がありません」） */
export function streakText(calendar: Pick<StudyCalendar, 'currentStreak' | 'todayCount' | 'longestStreak'>): string {
  if (calendar.currentStreak > 0) {
    return calendar.todayCount > 0 ? `${calendar.currentStreak}日連続・今日 ${calendar.todayCount}問` : `${calendar.currentStreak}日連続・今日はまだです`;
  }
  return calendar.longestStreak > 0 ? '今日はまだ解いていません' : 'まだ記録がありません';
}

/** 色の濃さの段階（0〜しきい値の数）。しきい値は src/config/calendar.ts */
export function calendarLevel(count: number, thresholds: readonly number[]): number {
  return thresholds.filter((min) => count >= min).length;
}

/** 1日の読み上げの文（「12月10日（木） 12問」「12月11日（金） なし」） */
export function dayText(day: StudyDay): string {
  return `${dateText(day.date)} ${day.count > 0 ? `${day.count}問` : 'なし'}`;
}

/** 「12月10日（木）」 */
function dateText(date: LocalDate): string {
  return `${date.month}月${date.day}日（${weekdayName(date.dayOfWeek())}）`;
}

/** 週の列の見出し: 見える月（その週に1日がある・最初の週だけ。ほかは空）と、読み上げの「12月6日からの週」 */
export function weekHeading(week: readonly StudyDay[], index: number): { month: string; label: string } {
  const [first] = week;
  if (first === undefined) return { month: '', label: '' };
  const showMonth = index === 0 || week.some((d) => d.date.day === 1);
  const monthDay = week.find((d) => d.date.day === 1) ?? first;
  return { month: showMonth ? `${monthDay.date.month}月` : '', label: `${first.date.month}月${first.date.day}日からの週` };
}

/** 期間のまとめ（「直近13週間: 学習した日 42日・回答 1,234問」） */
export function rangeSummaryText(calendar: Pick<StudyCalendar, 'weeks' | 'activeDays' | 'answersInRange'>): string {
  return `直近${calendar.weeks.length}週間: 学習した日 ${calendar.activeDays}日・回答 ${calendar.answersInRange.toLocaleString('ja-JP')}問`;
}

/** 色の見方（凡例の説明。しきい値から作る） */
export function legendText(thresholds: readonly number[]): string {
  return `色が濃いほど多く解いた日です（${thresholds.map((n) => `${n}問`).join('・')}以上で1段ずつ濃くなります）`;
}
