import { describe, expect, it } from 'vitest';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { LocalDate } from '../shared/LocalDate';
import { LearningRecords } from './LearningRecords';
import { freshDays, isTodayGoalMet, StudyPlan, todayMenu } from './StudyPlan';

// テストは TZ=Asia/Tokyo で実行される
const questions = Array.from({ length: 10 }, (_, i) => fictionalQuestionModel('GK01', i + 1));
const ids = questions.map((q) => q.id);
const plan = StudyPlan.of(LocalDate.of(2027, 3, 1), 10);
const today = LocalDate.of(2027, 2, 25);

describe('StudyPlan.daysLeft', () => {
  it('今日から試験日の前日までの日数（前日なら 1、当日は 0、過ぎたら負）', () => {
    expect(plan.daysLeft(LocalDate.of(2027, 2, 25))).toBe(4);
    expect(plan.daysLeft(LocalDate.of(2027, 2, 28))).toBe(1);
    expect(plan.daysLeft(LocalDate.of(2027, 3, 1))).toBe(0);
    expect(plan.daysLeft(LocalDate.of(2027, 3, 3))).toBe(-2);
  });

  it('月・年をまたいでも数える', () => {
    expect(plan.daysLeft(LocalDate.of(2026, 12, 31))).toBe(60);
  });
});

describe('freshDays（PR 28）', () => {
  it('仕上げの期間を除いた日数。試験日が近いときは残りの日数の半分（切り上げ）より少なくしない', () => {
    expect(freshDays(60, 10)).toBe(50);
    expect(freshDays(21, 10)).toBe(11);
    expect([20, 19, 11, 10, 3, 2, 1].map((days) => freshDays(days, 10))).toEqual([10, 10, 6, 5, 2, 1, 1]);
  });

  it('日が進んでも、目標どおりに解いていれば目標が急に増えない（仕上げの期間に入る前後も）', () => {
    let remaining = 900;
    let previous = Infinity;
    for (let days = 60; days >= 1; days--) {
      const target = Math.ceil(remaining / freshDays(days, 10));
      expect(target).toBeLessThanOrEqual(previous + 1);
      previous = target;
      remaining -= target;
    }
    expect(remaining).toBe(0);
  });
});

describe('StudyPlan.todayGoal', () => {
  it('答えていなければ、問題の数 ÷ 新しい問題を解く日数（切り上げ。残り 4日なら 2日）', () => {
    const goal = plan.todayGoal(today, ids, LearningRecords.from([]));
    expect(goal).toEqual({ kind: 'goal', daysLeft: 4, remainingAtStartOfDay: 10, target: 5, done: 0 });
  });

  it('昨日までに答えた問題は除き、今日はじめて答えた問題は「済」にする（今日答えても目標は下がらない）', () => {
    const answers = [
      // 昨日（端末ローカルの 2/24 23:59）に答えた → 答えた問題
      answerTo(questions[0]!, { at: '2027-02-24T23:59:00+09:00' }),
      answerTo(questions[1]!, { at: '2027-02-20T10:00:00+09:00' }),
      // 昨日答え、今日も答えた → 答えた問題（済には入れない）
      answerTo(questions[2]!, { at: '2027-02-24T08:00:00+09:00' }),
      answerTo(questions[2]!, { at: '2027-02-25T08:00:00+09:00' }),
      // 今日（0:00 ちょうど）はじめて答えた → 未回答として数え、済にする
      answerTo(questions[3]!, { at: '2027-02-25T00:00:00+09:00' }),
      // 今日2回答えても済は1問
      answerTo(questions[4]!, { at: '2027-02-25T09:00:00+09:00', correct: false }),
      answerTo(questions[4]!, { at: '2027-02-25T09:05:00+09:00' }),
    ];
    const goal = plan.todayGoal(today, ids, LearningRecords.from(answers));
    expect(goal).toEqual({ kind: 'goal', daysLeft: 4, remainingAtStartOfDay: 7, target: 4, done: 2 });
  });

  it('今日の判定は端末ローカルの0時（UTC の日付ではない）', () => {
    // 2027-02-24T15:30Z は JST 2/25 0:30（今日）
    const goal = plan.todayGoal(today, ids, LearningRecords.from([answerTo(questions[0]!, { at: '2027-02-24T15:30:00Z' })]));
    expect(goal).toMatchObject({ remainingAtStartOfDay: 10, done: 1 });
  });

  it('初めて答えた日が今日より後（端末の時計が戻った）なら、今日の分として数える', () => {
    const goal = plan.todayGoal(today, ids, LearningRecords.from([answerTo(questions[0]!, { at: '2027-02-26T09:00:00+09:00' })]));
    expect(goal).toMatchObject({ remainingAtStartOfDay: 10, done: 1 });
  });

  it('渡した問題だけを数える（取り込んでいない問題の回答は数えない。同じ ID は1問）', () => {
    const other = fictionalQuestionModel('GK02', 1);
    const answers = [answerTo(other, { at: '2027-02-25T09:00:00+09:00' }), answerTo(questions[0]!, { at: '2027-02-25T09:00:00+09:00' })];
    const goal = plan.todayGoal(today, [ids[0]!, ids[0]!, ids[1]!], LearningRecords.from(answers));
    expect(goal).toEqual({ kind: 'goal', daysLeft: 4, remainingAtStartOfDay: 2, target: 1, done: 1 });
  });

  it('仕上げの期間より前は、その期間を除いた日数で割る（PR 28）', () => {
    // 1/28 → 試験日の前日まで 32日。仕上げの 10日を除いた 22日で割る
    const many = Array.from({ length: 150 }, (_, i) => fictionalQuestionModel('GK02', i + 1).id);
    expect(plan.todayGoal(LocalDate.of(2027, 1, 28), many, LearningRecords.from([]))).toMatchObject({ daysLeft: 32, target: 7 });
  });

  it('試験日の前日は残りをすべて目標にする', () => {
    expect(plan.todayGoal(LocalDate.of(2027, 2, 28), ids, LearningRecords.from([]))).toMatchObject({ daysLeft: 1, target: 10 });
  });

  it('未回答が無い（問題が無い）なら目標は 0', () => {
    const answers = ids.map((_, i) => answerTo(questions[i]!, { at: '2027-02-01T09:00:00+09:00' }));
    expect(plan.todayGoal(today, ids, LearningRecords.from(answers))).toEqual({
      kind: 'goal',
      daysLeft: 4,
      remainingAtStartOfDay: 0,
      target: 0,
      done: 0,
    });
    expect(plan.todayGoal(today, [], LearningRecords.from([]))).toMatchObject({ remainingAtStartOfDay: 0, target: 0 });
  });

  it('試験日の当日と、過ぎた後は目標なし', () => {
    expect(plan.todayGoal(LocalDate.of(2027, 3, 1), ids, LearningRecords.from([]))).toEqual({ kind: 'exam-day' });
    expect(plan.todayGoal(LocalDate.of(2027, 3, 4), ids, LearningRecords.from([]))).toEqual({ kind: 'passed', daysAgo: 3 });
  });
});

describe('isTodayGoalMet', () => {
  const goal = { kind: 'goal', daysLeft: 4, remainingAtStartOfDay: 10, target: 3 } as const;
  it('今日はじめて答えた数が目標に届いたら達成', () => {
    expect(isTodayGoalMet({ ...goal, done: 2 })).toBe(false);
    expect(isTodayGoalMet({ ...goal, done: 3 })).toBe(true);
    expect(isTodayGoalMet({ ...goal, done: 5 })).toBe(true);
  });

  it('目標が 0（未回答が無い）・試験日の当日・過ぎた後は達成にしない', () => {
    expect(isTodayGoalMet({ ...goal, remainingAtStartOfDay: 0, target: 0, done: 0 })).toBe(false);
    expect(isTodayGoalMet({ kind: 'exam-day' })).toBe(false);
    expect(isTodayGoalMet({ kind: 'passed', daysAgo: 1 })).toBe(false);
  });
});

describe('todayMenu', () => {
  const goal = (target: number, done: number) => ({ kind: 'goal', daysLeft: 10, remainingAtStartOfDay: 100, target, done }) as const;

  it('復習の日が来た問題すべてと、今日の目標の残り', () => {
    expect(todayMenu(goal(12, 5), 3)).toEqual({ review: 3, fresh: 7 });
    expect(todayMenu(goal(12, 15), 3)).toEqual({ review: 3, fresh: 0 });
  });

  it('試験日が無い・当日・過ぎた後と、どちらも0問のときは null', () => {
    expect(todayMenu(null, 3)).toBeNull();
    expect(todayMenu({ kind: 'exam-day' }, 3)).toBeNull();
    expect(todayMenu({ kind: 'passed', daysAgo: 2 }, 3)).toBeNull();
    expect(todayMenu(goal(12, 12), 0)).toBeNull();
    expect(todayMenu(goal(0, 0), 0)).toBeNull();
  });
});
