import type { LapForecast } from '../../domain/learning/LapForecast';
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

/** 日付（「1/20」。年は書かない） */
export function monthDayText(date: LocalDate): string {
  return `${date.month}/${date.day}`;
}

/** 1日あたりのペース（「1日 平均 18問」。小数は四捨五入。1問未満なら「1日 平均 1問未満」） */
function paceText(pacePerDay: number): string {
  const rounded = Math.round(pacePerDay);
  return rounded === 0 ? '1日 平均 1問未満' : `1日 平均 ${rounded}問`;
}

/**
 * ホームの試験までのカードに添える1行（1周の見通し。PR 26）。試験日と比べられるときだけ（すべて答えたら出さない）
 */
export function lapHomeLine(forecast: LapForecast | null, windowDays: number): string | null {
  if (forecast?.kind !== 'progress' || forecast.exam === null) return null;
  if (forecast.finishOn === null) return `直近${windowDays}日は新しい問題を解いていません。試験までに1周するには1日 ${forecast.exam.requiredPerDay}問が必要です`;
  if (forecast.exam.onTrack) return `このペースなら ${monthDayText(forecast.finishOn)}ごろに1周（間に合います）`;
  return `このままだと ${monthDayText(forecast.finishOn)}ごろに1周。1日あと ${forecast.exam.extraPerDay}問で間に合います`;
}

/**
 * 学習診断の「1周の見通し」（PR 26）。見出しの1行と説明の行
 */
export function lapStatsText(forecast: LapForecast, windowDays: number): { headline: string; lines: string[] } {
  if (forecast.kind === 'done') return { headline: '1周しました', lines: [`取り込んだ ${forecast.total}問すべてに1回以上答えました。`] };
  const lines = [`取り込んだ ${forecast.total}問のうち ${forecast.answered}問に答えました。`];
  if (forecast.finishOn === null) {
    lines.push(`直近${windowDays}日（今日を除く）に新しく答えた問題がないため、終わる日の見込みは出せません。`);
  } else {
    lines.push(`直近${windowDays}日（今日を除く）のペースは${paceText(forecast.pacePerDay)}で、このペースなら ${monthDayText(forecast.finishOn)}ごろに1周します。`);
  }
  const { exam } = forecast;
  if (exam === null) {
    lines.push('試験日を設定すると、試験日に間に合うかも出します。');
  } else if (exam.onTrack) {
    lines.push(`試験日（${monthDayText(exam.examDate)}）の前日までに1周できる見込みです。`);
  } else {
    const more = forecast.finishOn === null ? '' : `（いまより ${exam.extraPerDay}問多く）`;
    lines.push(`試験日（${monthDayText(exam.examDate)}）の前日までに1周するには、1日 ${exam.requiredPerDay}問${more}が必要です。`);
  }
  return { headline: `1周まで あと ${forecast.remaining}問`, lines };
}
