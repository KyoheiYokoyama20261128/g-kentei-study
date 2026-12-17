import { describe, expect, it } from 'vitest';
import { LocalDate } from '../shared/LocalDate';
import { ValidationError } from '../shared/errors';
import { studyCalendar } from './StudyCalendar';

// テストは TZ=Asia/Tokyo で動く。日時は日本時間で書く
const answered = (...times: readonly string[]) => times.map((t) => ({ answeredAt: new Date(`${t}+09:00`) }));
// 2026-12-17 は木曜
const today = LocalDate.of(2026, 12, 17);

describe('studyCalendar', () => {
  it('今日の週を含む n 週を日曜始まりで並べ、今日より後は future', () => {
    const calendar = studyCalendar([], today, 2);
    expect(calendar.weeks).toHaveLength(2);
    expect(calendar.weeks.map((week) => week.map((d) => d.date.toString()))).toEqual([
      ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'],
      ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'],
    ]);
    expect(calendar.weeks[1]!.map((d) => d.future)).toEqual([false, false, false, false, false, true, true]);
  });

  it('日ごとの回数は端末ローカルの日付で数える（演習・模試を区別しない）', () => {
    // 12/15 23:30 と 12/16 0:10 は別の日
    const calendar = studyCalendar(answered('2026-12-15T23:30:00', '2026-12-16T00:10:00', '2026-12-16T21:00:00', '2026-12-17T08:00:00'), today, 1);
    expect(calendar.weeks[0]!.map((d) => d.count)).toEqual([0, 0, 1, 2, 1, 0, 0]);
    expect(calendar.todayCount).toBe(1);
    expect(calendar.activeDays).toBe(3);
    expect(calendar.answersInRange).toBe(4);
  });

  it('期間より前の回答はカレンダーに入らない（最長の連続には入る）', () => {
    const calendar = studyCalendar(answered('2026-11-01T10:00:00', '2026-11-02T10:00:00', '2026-11-03T10:00:00', '2026-12-17T10:00:00'), today, 1);
    expect(calendar.activeDays).toBe(1);
    expect(calendar.answersInRange).toBe(1);
    expect(calendar.longestStreak).toBe(3);
    expect(calendar.currentStreak).toBe(1);
  });

  it('連続日数: 今日答えていれば今日まで、まだなら昨日まで。途切れていれば 0', () => {
    const upToYesterday = answered('2026-12-14T10:00:00', '2026-12-15T10:00:00', '2026-12-16T10:00:00');
    expect(studyCalendar(upToYesterday, today, 1).currentStreak).toBe(3);
    expect(studyCalendar([...upToYesterday, ...answered('2026-12-17T07:00:00')], today, 1).currentStreak).toBe(4);
    expect(studyCalendar(answered('2026-12-14T10:00:00', '2026-12-15T10:00:00'), today, 1).currentStreak).toBe(0);
    expect(studyCalendar([], today, 1)).toMatchObject({ currentStreak: 0, longestStreak: 0, todayCount: 0 });
  });

  it('今日より後の回答（時計のずれ）は数えない', () => {
    const calendar = studyCalendar(answered('2026-12-18T10:00:00', '2026-12-19T10:00:00'), today, 1);
    expect(calendar).toMatchObject({ activeDays: 0, answersInRange: 0, longestStreak: 0 });
  });

  it.each([[0], [1.5]])('週の数 %s は ValidationError', (weeks) => {
    expect(() => studyCalendar([], today, weeks)).toThrow(ValidationError);
  });
});
