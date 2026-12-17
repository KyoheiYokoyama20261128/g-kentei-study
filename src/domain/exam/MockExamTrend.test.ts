import { describe, expect, it } from 'vitest';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { ChoiceOrder } from '../question/ChoiceOrder';
import type { Question } from '../question/Question';
import type { QuestionId } from '../question/QuestionId';
import type { SubjectCode } from '../question/SubjectCode';
import { MockExam } from './MockExam';
import { mockExamTrend } from './MockExamTrend';

const START = new Date('2026-12-10T20:00:00+09:00');
const at = (hours: number) => new Date(START.getTime() + hours * 3_600_000);
const wrongKey = (q: Question) => (['a', 'b', 'c', 'd'] as const).find((k) => k !== q.correctKey)!;
const OPTIONS = { pointLimit: 3, recentCount: 2 };

/**
 * 終わった模試を作る。answers は問題ごとに 'o'（正解）・'x'（不正解）・'-'（未回答）
 */
function finishedExam(id: string, hours: number, subjects: readonly SubjectCode[], answers: string): MockExam {
  const questions = subjects.map((subject, i) => fictionalQuestionModel(subject, i + 1));
  const byId = new Map<QuestionId, Question>(questions.map((q) => [q.id, q]));
  let exam = MockExam.start({
    id,
    preset: { questionCount: questions.length, timeLimitMs: 20 * 60_000 },
    questionIds: questions.map((q) => q.id),
    choiceOrders: questions.map(() => ChoiceOrder.identity()),
    now: at(hours),
  });
  questions.forEach((q, i) => {
    exam = exam.moveTo(i, 0, at(hours));
    if (answers[i] === 'o') exam = exam.select(q.correctKey, at(hours));
    if (answers[i] === 'x') exam = exam.select(wrongKey(q), at(hours));
  });
  return exam.finish(at(hours + 0.25), 0, byId);
}

describe('mockExamTrend', () => {
  it('終わった模試が無ければ空（途中の模試は数えない）', () => {
    const active = MockExam.start({
      id: 'active',
      preset: { questionCount: 1, timeLimitMs: 60_000 },
      questionIds: [fictionalQuestionModel('GK01', 1).id],
      choiceOrders: [ChoiceOrder.identity()],
      now: START,
    });
    expect(mockExamTrend([active], OPTIONS)).toEqual({ points: [], recentCount: 0, bySubject: [], weakest: null });
  });

  it('1回だけでも推移の点は1つ。科目が1科目なら弱い科目は無い', () => {
    const trend = mockExamTrend([finishedExam('e1', 0, ['GK01', 'GK01'], 'ox')], OPTIONS);
    expect(trend.points).toEqual([{ examId: 'e1', finishedAt: at(0.25), preset: { questionCount: 2, timeLimitMs: 20 * 60_000 }, total: 2, correct: 1 }]);
    expect(trend.bySubject).toEqual([{ subject: 'GK01', total: 2, correct: 1 }]);
    expect(trend.weakest).toBeNull();
  });

  it('終わった順（古い順）に並べ、新しいほうから pointLimit 回まで（未回答は不正解）', () => {
    const exams = [
      finishedExam('e3', 3, ['GK01', 'GK02'], 'oo'),
      finishedExam('e1', 1, ['GK01', 'GK02'], 'xx'),
      finishedExam('e4', 4, ['GK01', 'GK02', 'GK03', 'GK04'], 'o-xo'),
      finishedExam('e2', 2, ['GK01', 'GK02'], 'ox'),
    ];
    const trend = mockExamTrend(exams, OPTIONS);
    expect(trend.points.map((p) => p.examId)).toEqual(['e2', 'e3', 'e4']);
    expect(trend.points.map((p) => `${p.correct}/${p.total}`)).toEqual(['1/2', '2/2', '2/4']);
  });

  it('科目ごとは直近 recentCount 回を合わせ、正答率の低い順（同じなら科目の順）。一番低い科目が弱い科目', () => {
    const exams = [
      finishedExam('old', 0, ['GK01', 'GK02', 'GK03'], 'xxx'), // まとめに入らない
      finishedExam('e1', 1, ['GK01', 'GK02', 'GK03'], 'oxo'),
      finishedExam('e2', 2, ['GK01', 'GK02', 'GK03', 'GK03'], 'oooo'),
    ];
    const trend = mockExamTrend(exams, OPTIONS);
    expect(trend.recentCount).toBe(2);
    expect(trend.bySubject).toEqual([
      { subject: 'GK02', total: 2, correct: 1 },
      { subject: 'GK01', total: 2, correct: 2 },
      { subject: 'GK03', total: 3, correct: 3 },
    ]);
    expect(trend.weakest).toBe('GK02');
  });

  it('どの科目も同じ正答率なら弱い科目は無い', () => {
    const trend = mockExamTrend([finishedExam('e1', 0, ['GK01', 'GK02'], 'oo')], OPTIONS);
    expect(trend.bySubject.map((s) => s.subject)).toEqual(['GK01', 'GK02']);
    expect(trend.weakest).toBeNull();
  });
});
