import { describe, expect, it } from 'vitest';
import { LocalDate } from '../../domain/shared/LocalDate';
import { dateInputValue, needsExamDateReset, parseDateInput, todayGoalParts, todayGoalText } from './studyPlan';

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
