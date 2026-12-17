import { isTodayGoalMet, type TodayGoal } from '../../domain/learning/StudyPlan';
import { LocalDate } from '../../domain/shared/LocalDate';

/** 試験日と今日の目標（design.md 2.4・5.3 S1・S7）の表示用の文言 */

/** 試験日を決めていないときのホームの案内（設定へのリンク） */
export const NO_EXAM_DATE_TEXT = '試験日を設定すると、試験までの日数と今日の目標を出します';

/**
 * ホームの1行（「試験まで 23日・今日の目標 27問（済 5）」。design.md 5.3 S1）を、折り返してよい区切りごとに分けたもの。
 * 試験日の当日・過ぎた後は目標を出さない
 */
export function todayGoalParts(goal: TodayGoal): string[] {
  switch (goal.kind) {
    case 'exam-day':
      return ['今日は試験日です'];
    case 'passed':
      return ['試験日が過ぎました。', '設定で試験日を設定し直してください'];
    case 'goal': {
      const days = `試験まで ${goal.daysLeft}日・`;
      if (goal.remainingAtStartOfDay === 0) return [days, '未回答の問題はありません'];
      const done = isTodayGoalMet(goal) ? `済 ${goal.done}・達成` : `済 ${goal.done}`;
      return [days, `今日の目標 ${goal.target}問（${done}）`];
    }
  }
}

/** ホームの1行（区切りをつないだもの） */
export function todayGoalText(goal: TodayGoal): string {
  return todayGoalParts(goal).join('');
}

/** 試験日を選び直すよう案内するか（過ぎた後。ホームのカードを設定へのリンクにする） */
export function needsExamDateReset(goal: TodayGoal): boolean {
  return goal.kind === 'passed';
}

/** 日付の入力欄（`<input type="date">`）の値。試験日なしは空 */
export function dateInputValue(date: LocalDate | null): string {
  return date?.toString() ?? '';
}

/** 日付の入力欄の値を読む（空・読めない値は試験日なし） */
export function parseDateInput(value: string): LocalDate | null {
  if (value === '') return null;
  try {
    return LocalDate.parse(value);
  } catch {
    return null;
  }
}
