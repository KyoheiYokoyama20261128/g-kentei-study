import { describe, expect, it } from 'vitest';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { ChoiceOrder } from '../question/ChoiceOrder';
import type { Question } from '../question/Question';
import type { QuestionId } from '../question/QuestionId';
import { DomainError, ValidationError } from '../shared/errors';
import { MockExam, mockAnswerId } from './MockExam';

const questions = [fictionalQuestionModel('GK01', 1), fictionalQuestionModel('GK01', 2), fictionalQuestionModel('GK03', 7)];
const byId = new Map<QuestionId, Question>(questions.map((q) => [q.id, q]));
const START = new Date('2026-12-10T20:00:00+09:00');
const at = (minutes: number) => new Date(START.getTime() + minutes * 60_000);
const preset = { questionCount: 3, timeLimitMs: 20 * 60_000 };
const wrongKey = (q: Question) => (['a', 'b', 'c', 'd'] as const).find((k) => k !== q.correctKey)!;

function started(): MockExam {
  return MockExam.start({
    id: 'exam-1',
    preset,
    questionIds: questions.map((q) => q.id),
    choiceOrders: questions.map(() => ChoiceOrder.identity()),
    now: START,
  });
}

describe('MockExam', () => {
  it('始めたときは何も選んでおらず、1問目。締め切りは始めた時刻 + 制限時間', () => {
    const exam = started();
    expect(exam.position).toBe(0);
    expect(exam.currentId()).toBe(questions[0]!.id);
    expect(exam.currentSelection()).toBeNull();
    expect(exam.answeredCount()).toBe(0);
    expect(exam.unansweredCount()).toBe(3);
    expect(exam.flaggedCount()).toBe(0);
    expect(exam.isFinished()).toBe(false);
    expect(exam.deadline()).toEqual(at(20));
    expect(exam.remainingMs(at(5))).toBe(15 * 60_000);
  });

  it('時計は止まらない: 締め切りを過ぎたら時間切れで、残りは 0', () => {
    const exam = started();
    expect(exam.isTimeUp(at(19.99))).toBe(false);
    expect(exam.isTimeUp(at(20))).toBe(true);
    expect(exam.remainingMs(at(25))).toBe(0);
  });

  it('選ぶ（選び直せる）・見直すの印・移動。操作は新しい模試を返す', () => {
    const exam = started();
    const selected = exam.select('b', at(1)).select('c', at(1.5));
    expect(exam.currentSelection()).toBeNull();
    expect(selected.currentSelection()).toBe('c');
    expect(selected.updatedAt).toEqual(at(1.5));

    const flagged = selected.toggleFlag(at(2));
    expect(flagged.isCurrentFlagged()).toBe(true);
    expect(flagged.toggleFlag(at(2)).isCurrentFlagged()).toBe(false);

    const moved = flagged.moveTo(2, 90_000, at(3));
    expect(moved.position).toBe(2);
    expect(moved.isLast()).toBe(true);
    expect(moved.timeSpentMs).toEqual([90_000, 0, 0]);
    expect(moved.answeredCount()).toBe(1);
    expect(moved.flaggedCount()).toBe(1);
    // 戻ると、前に選んだ肢と印が残っている。表示時間は足していく
    const back = moved.moveTo(0, 30_000, at(4)).moveTo(1, 10_000, at(5));
    expect(back.timeSpentMs).toEqual([100_000, 0, 30_000]);
    expect(back.selections).toEqual(['c', null, null]);
    expect(back.flagged).toEqual([true, false, false]);
  });

  it('範囲の外へは移動できない。表示時間が数でない・負なら足さない', () => {
    const exam = started();
    expect(() => exam.moveTo(3, 0, at(1))).toThrow(ValidationError);
    expect(() => exam.moveTo(-1, 0, at(1))).toThrow(ValidationError);
    expect(exam.moveTo(1, Number.NaN, at(1)).moveTo(0, -5, at(1)).timeSpentMs).toEqual([0, 0, 0]);
  });

  it('時間切れ・終わった後は選べない', () => {
    const exam = started();
    expect(() => exam.select('a', at(20))).toThrow(DomainError);
    expect(() => exam.toggleFlag(at(21))).toThrow(DomainError);
    expect(() => exam.moveTo(1, 0, at(21))).toThrow(DomainError);
    const finished = exam.finish(at(5), 0, byId);
    expect(() => finished.select('a', at(6))).toThrow(DomainError);
  });

  it('終了して採点: 正解・不正解・未回答（未回答は不正解として数える）。科目ごとの得点と使った時間', () => {
    const [q1, q2, q3] = questions as [Question, Question, Question];
    const exam = started()
      .select(q1.correctKey, at(1))
      .moveTo(1, 60_000, at(2))
      .select(wrongKey(q2), at(3))
      .moveTo(2, 60_000, at(4));
    const finished = exam.finish(at(12), 45_000, byId);
    expect(finished.isFinished()).toBe(true);
    expect(finished.finishedAt).toEqual(at(12));
    expect(finished.outcomes).toEqual(['correct', 'wrong', 'unanswered']);
    expect(finished.timeSpentMs).toEqual([60_000, 60_000, 45_000]);
    expect(finished.result()).toEqual({
      total: 3,
      correct: 1,
      wrong: 1,
      unanswered: 1,
      bySubject: [
        { subject: 'GK01', total: 2, correct: 1 },
        { subject: 'GK03', total: 1, correct: 0 },
      ],
      usedMs: 12 * 60_000,
    });
    expect(q3.id).toBe(finished.questionIds[2]);
    // 2回終わらせても同じ
    expect(finished.finish(at(15), 1000, byId)).toBe(finished);
  });

  it('開き直したときに時間切れなら、締め切りの時刻で終わる（使った時間は制限時間）', () => {
    const finished = started().select('a', at(1)).finish(at(90), 0, byId);
    expect(finished.finishedAt).toEqual(at(20));
    expect(finished.result().usedMs).toBe(20 * 60_000);
  });

  it('問題が見つからない（取り込みを消した科目）ものは採点できないので未回答と同じ', () => {
    const [q1] = questions as [Question];
    const finished = started().select(q1.correctKey, at(1)).finish(at(2), 0, new Map());
    expect(finished.outcomes).toEqual(['unanswered', 'unanswered', 'unanswered']);
    expect(finished.toAnswers(new Map())).toEqual([]);
  });

  it('学習記録に入れる回答は選んだ問題だけ（mode: mock・終わった時刻・表示時間）。ID は模試の ID と番号から決まる', () => {
    const [q1, , q3] = questions as [Question, Question, Question];
    const finished = started()
      .select(q1.correctKey, at(1))
      .moveTo(2, 30_000, at(2))
      .select(wrongKey(q3), at(3))
      .finish(at(10), 15_000, byId);
    const answers = finished.toAnswers(byId);
    expect(answers.map((a) => a.toSnapshot())).toEqual([
      {
        id: 'exam-1:1',
        questionId: q1.id,
        chosenKey: q1.correctKey,
        isCorrect: true,
        answeredAt: at(10),
        elapsedMs: 30_000,
        mode: 'mock',
        sessionId: 'exam-1',
      },
      {
        id: 'exam-1:3',
        questionId: q3.id,
        chosenKey: wrongKey(q3),
        isCorrect: false,
        answeredAt: at(10),
        elapsedMs: 15_000,
        mode: 'mock',
        sessionId: 'exam-1',
      },
    ]);
    expect(mockAnswerId('exam-1', 0)).toBe('exam-1:1');
    // 同じ模試からは何度作っても同じ ID
    expect(finished.toAnswers(byId).map((a) => a.id)).toEqual(['exam-1:1', 'exam-1:3']);
  });

  it('終わる前は採点の結果も回答も無い', () => {
    expect(() => started().result()).toThrow(DomainError);
    expect(() => started().toAnswers(byId)).toThrow(DomainError);
  });

  it('保存した形から戻すと同じ。形が合わなければ ValidationError', () => {
    const exam = started().select('b', at(1)).toggleFlag(at(1)).finish(at(3), 1000, byId);
    expect(MockExam.restore(exam.toSnapshot())).toEqual(exam);
    const snapshot = started().toSnapshot();
    expect(() => MockExam.start({ ...snapshot, questionIds: [], choiceOrders: [], now: START })).toThrow(ValidationError);
    expect(() => MockExam.restore({ ...snapshot, questionIds: [questions[0]!.id, questions[0]!.id, questions[1]!.id] })).toThrow(ValidationError);
    expect(() => MockExam.restore({ ...snapshot, selections: ['e' as never, null, null] })).toThrow(ValidationError);
    expect(() => MockExam.restore({ ...snapshot, flagged: [false] })).toThrow(ValidationError);
    expect(() => MockExam.restore({ ...snapshot, timeSpentMs: [-1, 0, 0] })).toThrow(ValidationError);
    expect(() => MockExam.restore({ ...snapshot, position: 3 })).toThrow(ValidationError);
    expect(() => MockExam.restore({ ...snapshot, outcomes: ['correct', 'wrong', 'unanswered'] })).toThrow(ValidationError);
    expect(() => MockExam.restore({ ...snapshot, finishedAt: at(3) })).toThrow(ValidationError);
    expect(() => MockExam.restore({ ...snapshot, preset: { questionCount: 0, timeLimitMs: 1 } })).toThrow(ValidationError);
    expect(() => MockExam.restore({ ...snapshot, preset: { questionCount: 3, timeLimitMs: 0 } })).toThrow(ValidationError);
  });
});
