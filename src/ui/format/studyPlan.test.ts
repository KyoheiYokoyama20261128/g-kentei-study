import { describe, expect, it } from 'vitest';
import { LocalDate } from '../../domain/shared/LocalDate';
import type { ExamOutlook, LapForecast } from '../../domain/learning/LapForecast';
import { dateInputValue, lapHomeLine, lapStatsText, monthDayText, needsExamDateReset, parseDateInput, todayGoalParts, todayGoalText } from './studyPlan';

const goal = { kind: 'goal', daysLeft: 23, remainingAtStartOfDay: 600, target: 27, done: 5 } as const;

describe('todayGoalText', () => {
  it('試験までの日数・今日の目標・済（design.md 5.3 S1）', () => {
    expect(todayGoalText(goal)).toBe('試験まで 23日・今日の目標 27問（済 5）');
  });

  it('折り返してよいところで区切る（「済 2・達成」の途中で折り返さない）', () => {
    expect(todayGoalParts({ ...goal, done: 27 })).toEqual(['試験まで 23日・', '今日の目標 27問（済 27・達成）']);
    expect(todayGoalParts({ kind: 'passed', daysAgo: 1 })).toEqual(['試験日が過ぎました。', '設定で試験日を設定し直してください']);
  });

  it('目標に届いたら「達成」を足す', () => {
    expect(todayGoalText({ ...goal, done: 27 })).toBe('試験まで 23日・今日の目標 27問（済 27・達成）');
    expect(todayGoalText({ ...goal, done: 30 })).toBe('試験まで 23日・今日の目標 27問（済 30・達成）');
  });

  it('今日の0時の時点で未回答が無ければ目標を出さない', () => {
    expect(todayGoalText({ ...goal, remainingAtStartOfDay: 0, target: 0, done: 0 })).toBe('試験まで 23日・未回答の問題はありません');
  });

  it('試験日の当日と、過ぎた後', () => {
    expect(todayGoalText({ kind: 'exam-day' })).toBe('今日は試験日です');
    expect(todayGoalText({ kind: 'passed', daysAgo: 2 })).toBe('試験日が過ぎました。設定で試験日を設定し直してください');
    expect(needsExamDateReset({ kind: 'passed', daysAgo: 2 })).toBe(true);
    expect(needsExamDateReset({ kind: 'exam-day' })).toBe(false);
    expect(needsExamDateReset(goal)).toBe(false);
  });
});

describe('日付の入力欄', () => {
  it('試験日 ⇔ 入力欄の値（YYYY-MM-DD。試験日なしは空）', () => {
    expect(dateInputValue(LocalDate.of(2027, 3, 1))).toBe('2027-03-01');
    expect(dateInputValue(null)).toBe('');
    expect(parseDateInput('2027-03-01')).toEqual(LocalDate.of(2027, 3, 1));
    expect(parseDateInput('')).toBeNull();
    expect(parseDateInput('2027-02-30')).toBeNull();
  });
});

describe('1周の見通し（PR 26）', () => {
  const exam = (change: Partial<ExamOutlook>): ExamOutlook => ({ examDate: LocalDate.of(2027, 1, 10), daysLeft: 20, requiredPerDay: 27, onTrack: false, extraPerDay: 9, ...change });
  const progress = (change: Partial<Extract<LapForecast, { kind: 'progress' }>> = {}): LapForecast => ({
    kind: 'progress',
    total: 900,
    answered: 480,
    remaining: 420,
    pacePerDay: 18.3,
    finishOn: LocalDate.of(2027, 1, 20),
    exam: null,
    ...change,
  });

  it('日付は「月/日」', () => {
    expect(monthDayText(LocalDate.of(2027, 1, 5))).toBe('1/5');
  });

  it('ホームの1行は試験日と比べられるときだけ', () => {
    expect(lapHomeLine(null, 7)).toBeNull();
    expect(lapHomeLine({ kind: 'done', total: 900 }, 7)).toBeNull();
    expect(lapHomeLine(progress(), 7)).toBeNull();
    expect(lapHomeLine(progress({ exam: exam({}) }), 7)).toBe('このままだと 1/20ごろに1周。1日あと 9問で間に合います');
    expect(lapHomeLine(progress({ finishOn: LocalDate.of(2027, 1, 5), exam: exam({ onTrack: true, extraPerDay: 0 }) }), 7)).toBe('このペースなら 1/5ごろに1周（間に合います）');
    expect(lapHomeLine(progress({ pacePerDay: 0, finishOn: null, exam: exam({ extraPerDay: 27 }) }), 7)).toBe('直近7日は新しい問題を解いていません。試験までに1周するには1日 27問が必要です');
  });

  it('学習診断の見出しと説明', () => {
    expect(lapStatsText({ kind: 'done', total: 900 }, 7)).toEqual({ headline: '1周しました', lines: ['取り込んだ 900問すべてに1回以上答えました。'] });
    expect(lapStatsText(progress(), 7)).toEqual({
      headline: '1周まで あと 420問',
      lines: [
        '取り込んだ 900問のうち 480問に答えました。',
        '直近7日（今日を除く）のペースは1日 平均 18問で、このペースなら 1/20ごろに1周します。',
        '試験日を設定すると、試験日に間に合うかも出します。',
      ],
    });
    expect(lapStatsText(progress({ exam: exam({}) }), 7).lines[2]).toBe('試験日（1/10）の前日までに1周するには、1日 27問（いまより 9問多く）が必要です。');
    expect(lapStatsText(progress({ exam: exam({ onTrack: true, extraPerDay: 0 }) }), 7).lines[2]).toBe('試験日（1/10）の前日までに1周できる見込みです。');
    const idle = lapStatsText(progress({ pacePerDay: 0, finishOn: null, exam: exam({ extraPerDay: 27 }) }), 7);
    expect(idle.lines.slice(1)).toEqual([
      '直近7日（今日を除く）に新しく答えた問題がないため、終わる日の見込みは出せません。',
      '試験日（1/10）の前日までに1周するには、1日 27問が必要です。',
    ]);
    expect(lapStatsText(progress({ pacePerDay: 0.3 }), 7).lines[1]).toContain('1日 平均 1問未満');
  });
});
