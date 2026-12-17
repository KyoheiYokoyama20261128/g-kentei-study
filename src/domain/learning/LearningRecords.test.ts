import { describe, expect, it } from 'vitest';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { QuestionId } from '../question/QuestionId';
import { ValidationError } from '../shared/errors';
import { LearningRecord } from './LearningRecord';
import { LearningRecords, latestAccuracy } from './LearningRecords';

const q1 = fictionalQuestionModel('GK01', 1);
const q2 = fictionalQuestionModel('GK01', 2);
const q3 = fictionalQuestionModel('GK02', 1);

describe('LearningRecord', () => {
  it('回答を時刻の順に並べ、そこから回数・最新・連続正解を導く', () => {
    const record = LearningRecord.of(q1.id, [
      answerTo(q1, { at: '2026-12-03T00:00:00Z', correct: true }),
      answerTo(q1, { at: '2026-12-01T00:00:00Z', correct: false }),
      answerTo(q1, { at: '2026-12-02T00:00:00Z', correct: true }),
    ]);
    expect(record.isAnswered()).toBe(true);
    expect(record.attemptCount()).toBe(3);
    expect(record.correctCount()).toBe(2);
    expect(record.latest()?.answeredAt.toISOString()).toBe('2026-12-03T00:00:00.000Z');
    expect(record.isLatestCorrect()).toBe(true);
    expect(record.firstAnsweredAt()?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(record.consecutiveCorrect()).toBe(2);
  });

  it('答えていない問題の記録は空', () => {
    const record = LearningRecord.of(q1.id, []);
    expect(record.isAnswered()).toBe(false);
    expect(record.latest()).toBeNull();
    expect(record.isLatestCorrect()).toBe(false);
    expect(record.firstAnsweredAt()).toBeNull();
    expect(record.consecutiveCorrect()).toBe(0);
  });

  it('withAnswer は回答を足した新しい記録を返す（元は変えない）', () => {
    const empty = LearningRecord.of(q1.id, []);
    const next = empty.withAnswer(answerTo(q1, { at: '2026-12-01T00:00:00Z', correct: false }));
    expect(empty.attemptCount()).toBe(0);
    expect(next.attemptCount()).toBe(1);
    expect(next.consecutiveCorrect()).toBe(0);
  });

  it('ほかの問題の回答が混ざっていれば ValidationError', () => {
    expect(() => LearningRecord.of(q1.id, [answerTo(q2, { at: '2026-12-01T00:00:00Z' })])).toThrow(ValidationError);
  });
});

describe('LearningRecords', () => {
  const answers = [
    answerTo(q1, { at: '2026-12-01T00:00:00Z', correct: false }),
    answerTo(q1, { at: '2026-12-02T00:00:00Z', correct: true }),
    answerTo(q2, { at: '2026-12-02T00:00:00Z', correct: false }),
    answerTo(q3, { at: '2026-12-02T00:00:00Z', correct: true }),
    // 取り込みを消した問題の記録（数えない）
    answerTo(fictionalQuestionModel('GK05', 9), { at: '2026-12-02T00:00:00Z', correct: true }),
  ];
  const records = LearningRecords.from(answers);

  it('問題ごとの記録を返す（答えていなければ空の記録）', () => {
    expect(records.of(q1.id).attemptCount()).toBe(2);
    expect(records.of(QuestionId.of('GK06', 1)).isAnswered()).toBe(false);
  });

  it('科目ごとに、問題の数・回答済み・最新の回答が正解の数を数える（いまある問題だけ）', () => {
    const overview = records.overview([q1, q2, q3, fictionalQuestionModel('GK02', 2)]);
    expect(overview.subjects.map((s) => s.subject)).toEqual(['GK01', 'GK02', 'GK03', 'GK04', 'GK05', 'GK06']);
    expect(overview.subjects[0]).toEqual({ subject: 'GK01', questionCount: 2, answeredCount: 2, latestCorrectCount: 1 });
    expect(overview.subjects[1]).toEqual({ subject: 'GK02', questionCount: 2, answeredCount: 1, latestCorrectCount: 1 });
    expect(overview.subjects[4]).toEqual({ subject: 'GK05', questionCount: 0, answeredCount: 0, latestCorrectCount: 0 });
    expect(overview.total).toEqual({ questionCount: 4, answeredCount: 3, latestCorrectCount: 2 });
  });
});

describe('latestAccuracy', () => {
  it('回答済みのうち最新が正解の割合。答えていなければ null', () => {
    expect(latestAccuracy({ answeredCount: 4, latestCorrectCount: 3 })).toBe(0.75);
    expect(latestAccuracy({ answeredCount: 2, latestCorrectCount: 0 })).toBe(0);
    expect(latestAccuracy({ answeredCount: 0, latestCorrectCount: 0 })).toBeNull();
  });
});
