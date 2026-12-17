import { describe, expect, it } from 'vitest';
import { studyCalendar } from '../../domain/learning/StudyCalendar';
import { LocalDate } from '../../domain/shared/LocalDate';
import { calendarLevel, dayText, legendText, rangeSummaryText, streakText, weekHeading } from './calendar';

describe('学習カレンダーの表示', () => {
  it('ホームのカードの1行', () => {
    expect(streakText({ currentStreak: 5, todayCount: 12, longestStreak: 9 })).toBe('5日連続・今日 12問');
    expect(streakText({ currentStreak: 4, todayCount: 0, longestStreak: 9 })).toBe('4日連続・今日はまだです');
    expect(streakText({ currentStreak: 0, todayCount: 0, longestStreak: 9 })).toBe('今日はまだ解いていません');
    expect(streakText({ currentStreak: 0, todayCount: 0, longestStreak: 0 })).toBe('まだ記録がありません');
  });

  it('色の段階はしきい値以上の数', () => {
    const thresholds = [1, 10, 20, 40];
    expect([0, 1, 9, 10, 39, 40, 200].map((n) => calendarLevel(n, thresholds))).toEqual([0, 1, 1, 2, 3, 4, 4]);
  });

  it('1日の読み上げの文', () => {
    expect(dayText({ date: LocalDate.of(2026, 12, 10), count: 12, future: false })).toBe('12月10日（木） 12問');
    expect(dayText({ date: LocalDate.of(2026, 12, 13), count: 0, future: false })).toBe('12月13日（日） なし');
  });

  it('週の見出しは、最初の週と1日を含む週だけ月を見せる', () => {
    // 2027-01-07(木) の3週: 12/20〜・12/27〜（1/1 を含む）・1/3〜
    const { weeks } = studyCalendar([], LocalDate.of(2027, 1, 7), 3);
    expect(weeks.map((week, i) => weekHeading(week, i))).toEqual([
      { month: '12月', label: '12月20日からの週' },
      { month: '1月', label: '12月27日からの週' },
      { month: '', label: '1月3日からの週' },
    ]);
  });

  it('期間のまとめと凡例の説明', () => {
    expect(rangeSummaryText({ weeks: Array.from({ length: 13 }, () => []), activeDays: 42, answersInRange: 1234 })).toBe(
      '直近13週間: 学習した日 42日・回答 1,234問',
    );
    expect(legendText([1, 10, 20, 40])).toBe('色が濃いほど多く解いた日です（1問・10問・20問・40問以上で1段ずつ濃くなります）');
  });
});
