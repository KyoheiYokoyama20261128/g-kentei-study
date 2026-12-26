import { describe, expect, it } from 'vitest';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { firstAttemptAccuracy, firstAttemptStats } from './FirstAttemptStats';
import { LearningRecords } from './LearningRecords';

const [a1, a2, a3] = [1, 2, 3].map((n) => fictionalQuestionModel('GK01', n)) as [ReturnType<typeof fictionalQuestionModel>, ReturnType<typeof fictionalQuestionModel>, ReturnType<typeof fictionalQuestionModel>];
const b1 = fictionalQuestionModel('GK02', 1);
const questions = [b1, a1, a2, a3];
const summary = (records: LearningRecords, maxWeeks = 8) => {
  const stats = firstAttemptStats(questions, records, maxWeeks);
  return { ...stats, weeks: stats.weeks.map((w) => [w.startsOn.toString(), w.firstCorrectCount, w.answeredCount]) };
};

describe('firstAttemptStats', () => {
  it('初めての回答だけで数え、解き直しでは変わらない（渡す順によらない）', () => {
    const records = LearningRecords.from([
      answerTo(a1, { at: '2026-12-09T10:00:00+09:00', correct: true }), // 解き直し
      answerTo(a1, { at: '2026-12-08T10:00:00+09:00', correct: false }),
      answerTo(a2, { at: '2026-12-08T10:00:00+09:00', correct: true }),
      answerTo(a2, { at: '2026-12-09T10:00:00+09:00', correct: false }), // 解き直し
      answerTo(b1, { at: '2026-12-08T10:00:00+09:00', correct: false, mode: 'mock' }), // 模試も数える
    ]);
    expect(summary(records)).toEqual({
      total: { answeredCount: 3, firstCorrectCount: 1 },
      subjects: [
        { subject: 'GK01', answeredCount: 2, firstCorrectCount: 1 },
        { subject: 'GK02', answeredCount: 1, firstCorrectCount: 0 },
      ],
      weeks: [['2026-12-06', 1, 3]],
    });
  });

  it('週は日曜始まりの端末ローカルの日付。答えた週だけを古い順に、新しいほうから決まった数', () => {
    const records = LearningRecords.from([
      answerTo(a1, { at: '2026-12-05T23:59:00+09:00', correct: true }), // 土曜
      answerTo(a2, { at: '2026-12-06T00:00:00+09:00', correct: false }), // 日曜（次の週）
      answerTo(a3, { at: '2026-12-26T10:00:00+09:00', correct: true }), // 1週空く
    ]);
    expect(summary(records).weeks).toEqual([['2026-11-29', 1, 1], ['2026-12-06', 0, 1], ['2026-12-20', 1, 1]]);
    const recent = summary(records, 2);
    expect(recent.weeks.map(([start]) => start)).toEqual(['2026-12-06', '2026-12-20']);
    expect(recent.total.answeredCount).toBe(3); // 全体は週の数で切らない
  });

  it('いまある問題だけを数える。答えていなければ空', () => {
    const removed = LearningRecords.from([answerTo(fictionalQuestionModel('GK03', 1), { at: '2026-12-08T10:00:00+09:00' })]);
    expect(summary(removed)).toEqual({ total: { answeredCount: 0, firstCorrectCount: 0 }, subjects: [], weeks: [] });
  });

  it('週の数は1以上の整数', () => {
    expect(() => firstAttemptStats(questions, LearningRecords.from([]), 0)).toThrow('週の数は1以上の整数です（0）');
  });
});

describe('firstAttemptAccuracy', () => {
  it('答えていなければ null', () => {
    expect(firstAttemptAccuracy({ answeredCount: 4, firstCorrectCount: 3 })).toBe(0.75);
    expect(firstAttemptAccuracy({ answeredCount: 0, firstCorrectCount: 0 })).toBeNull();
  });
});
