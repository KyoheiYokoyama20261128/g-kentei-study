import { LocalDate } from '../shared/LocalDate';
import { ValidationError } from '../shared/errors';
import type { Answer } from './Answer';

/** カレンダーの1日（design.md 2.4。PR 19） */
export interface StudyDay {
  readonly date: LocalDate;
  /** その日（端末ローカルの日付）に答えた回数（演習・模試の両方） */
  readonly count: number;
  /** 今日より後（週の終わりまでの空き。色を付けない） */
  readonly future: boolean;
}

/** 学習カレンダー（design.md 2.4・5.3 S13。PR 19）。回答の日時から毎回導く（保存しない） */
export interface StudyCalendar {
  /** 週ごとの7日（日曜始まり。古い週から順に。最後の週に今日が入る） */
  readonly weeks: readonly (readonly StudyDay[])[];
  /** 今日答えた回数 */
  readonly todayCount: number;
  /** いま続いている日数（今日答えていれば今日まで、まだなら昨日まで数える。途切れていれば 0） */
  readonly currentStreak: number;
  /** これまででいちばん長く続いた日数（カレンダーの外の日も含む） */
  readonly longestStreak: number;
  /** カレンダーの期間に答えた日の数と回数 */
  readonly activeDays: number;
  readonly answersInRange: number;
}

/**
 * 学習カレンダーを作る。期間は今日の週を含む `weeks` 週（日曜始まり）。
 * 日付は回答の時刻の端末ローカルの日付（`LocalDate.fromDate`）で数える
 */
export function studyCalendar(answers: readonly Pick<Answer, 'answeredAt'>[], today: LocalDate, weeks: number): StudyCalendar {
  if (!Number.isInteger(weeks) || weeks < 1) throw new ValidationError('weeks', `週の数は1以上の整数です（${weeks}）`);
  const counts = new Map<string, number>();
  for (const answer of answers) {
    const key = LocalDate.fromDate(answer.answeredAt).toString();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const countOn = (date: LocalDate) => counts.get(date.toString()) ?? 0;

  const firstDay = today.plusDays(-today.dayOfWeek() - (weeks - 1) * 7);
  const calendarWeeks: StudyDay[][] = [];
  let activeDays = 0;
  let answersInRange = 0;
  for (let w = 0; w < weeks; w++) {
    const week: StudyDay[] = [];
    for (let d = 0; d < 7; d++) {
      const date = firstDay.plusDays(w * 7 + d);
      const future = date.compareTo(today) > 0;
      const count = future ? 0 : countOn(date);
      if (count > 0) {
        activeDays++;
        answersInRange += count;
      }
      week.push(Object.freeze({ date, count, future }));
    }
    calendarWeeks.push(week);
  }

  const todayCount = countOn(today);
  let currentStreak = 0;
  for (let day = todayCount > 0 ? today : today.plusDays(-1); countOn(day) > 0; day = day.plusDays(-1)) currentStreak++;

  return Object.freeze({
    weeks: Object.freeze(calendarWeeks.map((week) => Object.freeze(week))),
    todayCount,
    currentStreak,
    longestStreak: longestStreakOf([...counts.keys()].map((key) => LocalDate.parse(key)).filter((date) => date.compareTo(today) <= 0)),
    activeDays,
    answersInRange,
  });
}

/** 続いた日数のいちばん長いもの（答えた日の並びから） */
function longestStreakOf(days: readonly LocalDate[]): number {
  const sorted = [...days].sort((a, b) => a.compareTo(b));
  let longest = 0;
  let run = 0;
  let previous: LocalDate | null = null;
  for (const day of sorted) {
    run = previous !== null && previous.daysBetween(day) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  return longest;
}
