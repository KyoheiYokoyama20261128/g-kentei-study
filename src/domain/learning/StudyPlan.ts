import type { QuestionId } from '../question/QuestionId';
import { LocalDate } from '../shared/LocalDate';
import type { LearningRecords } from './LearningRecords';

/** 今日の目標（design.md 2.4）。試験日の当日・過ぎた後は目標を出さない */
export type TodayGoal =
  | {
      readonly kind: 'goal';
      /** 今日から試験日の前日までの日数（今日を含む。試験日の前日なら 1） */
      readonly daysLeft: number;
      /** 今日の0時の時点で未回答だった問題の数（design.md 8.2 Q11） */
      readonly remainingAtStartOfDay: number;
      /** 今日の目標の問題数（`ceil(remainingAtStartOfDay ÷ daysLeft)`。未回答が無ければ 0） */
      readonly target: number;
      /** 今日はじめて答えた問題の数（済） */
      readonly done: number;
    }
  | { readonly kind: 'exam-day' }
  | {
      readonly kind: 'passed';
      /** 試験日から何日過ぎたか（1以上） */
      readonly daysAgo: number;
    };

/** 今日の目標を達成したか（目標が1問以上で、今日はじめて答えた数が目標に届いた） */
export function isTodayGoalMet(goal: TodayGoal): boolean {
  return goal.kind === 'goal' && goal.target > 0 && goal.done >= goal.target;
}

/** 今日のメニューの問題数（design.md 2.4・5.3 S1。PR 18） */
export interface TodayMenu {
  /** 復習の日が来た問題の数 */
  readonly review: number;
  /** 今日の目標の残り（新しく解く未回答の問題の数） */
  readonly fresh: number;
}

/**
 * 今日のメニュー（ホームの［今日の分を解く］。PR 18）: 復習の日が来た問題すべてと、今日の目標の残り（目標 − 済）。
 * 試験日が無い・当日・過ぎた後と、どちらも0問のときは null（カードを出さない）
 */
export function todayMenu(goal: TodayGoal | null, dueCount: number): TodayMenu | null {
  if (goal === null || goal.kind !== 'goal') return null;
  const menu = { review: dueCount, fresh: Math.max(goal.target - goal.done, 0) };
  return menu.review + menu.fresh > 0 ? menu : null;
}

/**
 * 試験日までの日数と今日の目標（design.md 2.4）。試験日は設定（端末ローカルの年月日）から作り、保存はしない。
 * 目標は今日の0時の時点で数えるので、今日答えた分で目標は下がらない（「済」が増える）
 */
export class StudyPlan {
  private constructor(readonly examDate: LocalDate) {}

  static of(examDate: LocalDate): StudyPlan {
    return new StudyPlan(examDate);
  }

  /** 今日から試験日の前日までの日数（試験日の前日なら 1、当日は 0、過ぎていれば負） */
  daysLeft(today: LocalDate): number {
    return today.daysBetween(this.examDate);
  }

  /**
   * 今日の目標。`questionIds` は対象の問題（いま取り込んである問題）。
   * 初めて答えた日が今日より前の問題は「答えた問題」、それ以外は今日の0時の時点で未回答とし、そのうち今日答えたものを「済」と数える
   */
  todayGoal(today: LocalDate, questionIds: readonly QuestionId[], records: LearningRecords): TodayGoal {
    const daysLeft = this.daysLeft(today);
    if (daysLeft === 0) return { kind: 'exam-day' };
    if (daysLeft < 0) return { kind: 'passed', daysAgo: -daysLeft };

    let remainingAtStartOfDay = 0;
    let done = 0;
    for (const id of new Set(questionIds)) {
      const first = records.of(id).firstAnsweredAt();
      if (first !== null && LocalDate.fromDate(first).compareTo(today) < 0) continue;
      remainingAtStartOfDay++;
      // 端末の時計が戻った（初めて答えた日が今日より後）ときも、今日の分として数える
      if (first !== null) done++;
    }
    return { kind: 'goal', daysLeft, remainingAtStartOfDay, target: Math.ceil(remainingAtStartOfDay / daysLeft), done };
  }
}
