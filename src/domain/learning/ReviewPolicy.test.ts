import { describe, expect, it } from 'vitest';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { ValidationError } from '../shared/errors';
import { LocalDate } from '../shared/LocalDate';
import { AnswerMark } from './AnswerMark';
import { LearningRecord } from './LearningRecord';
import { LearningRecords } from './LearningRecords';
import { dueForReview, ExamDateReviewPolicy, IntervalReviewPolicy, isDueForReview, reviewContextFor } from './ReviewPolicy';

// テストは TZ=Asia/Tokyo で動く。日時は日本時間で書く
const question = fictionalQuestionModel('GK02', 3);
const policy = new IntervalReviewPolicy([1, 3, 7, 14, 30]);

/** [日本時間の日時, 正解か] の並びから記録を作る */
function recordOf(...answers: readonly [string, boolean][]): LearningRecord {
  return LearningRecord.of(
    question.id,
    answers.map(([at, correct], i) => answerTo(question, { at: `${at}+09:00`, correct, id: `a-${i}` })),
  );
}

const due = (record: LearningRecord) => policy.dueOn(record)?.toString() ?? null;

describe('IntervalReviewPolicy', () => {
  it('一度も間違えていなければ対象外（答えていなくても）', () => {
    expect(due(recordOf())).toBeNull();
    expect(due(recordOf(['2026-12-01T10:00:00', true], ['2026-12-05T10:00:00', true]))).toBeNull();
  });

  it('間違えたら翌日。予定日より前の正解では進めない（同じ日の正解も）', () => {
    expect(due(recordOf(['2026-12-01T10:00:00', false]))).toBe('2026-12-02');
    expect(due(recordOf(['2026-12-01T10:00:00', false], ['2026-12-01T10:05:00', true], ['2026-12-01T10:10:00', true]))).toBe('2026-12-02');
  });

  it('予定日以降に正解したら次の段階。次の予定は正解した日から数える（遅れて解いても）', () => {
    expect(due(recordOf(['2026-12-01T10:00:00', false], ['2026-12-02T08:00:00', true]))).toBe('2026-12-05');
    expect(due(recordOf(['2026-12-01T10:00:00', false], ['2026-12-10T08:00:00', true]))).toBe('2026-12-13');
  });

  it('1・3・7・14・30日とたどり、最後の予定日以降に正解したら復習を終える。また間違えたら翌日に戻る', () => {
    const answers: [string, boolean][] = [['2026-12-01T10:00:00', false]];
    const expected = ['2026-12-05', '2026-12-12', '2026-12-26', '2027-01-25'];
    const reviewDays = ['2026-12-02', '2026-12-05', '2026-12-12', '2026-12-26'];
    reviewDays.forEach((day, i) => {
      answers.push([`${day}T09:00:00`, true]);
      expect(due(recordOf(...answers))).toBe(expected[i]);
    });
    answers.push(['2027-01-25T09:00:00', true]);
    expect(due(recordOf(...answers))).toBeNull();
    answers.push(['2027-01-30T09:00:00', true]);
    expect(due(recordOf(...answers))).toBeNull();
    answers.push(['2027-02-01T09:00:00', false]);
    expect(due(recordOf(...answers))).toBe('2027-02-02');
  });

  it('途中で間違えたら段階 0 に戻る（その日の翌日）', () => {
    const record = recordOf(['2026-12-01T10:00:00', false], ['2026-12-02T10:00:00', true], ['2026-12-04T10:00:00', false]);
    expect(due(record)).toBe('2026-12-05');
  });

  it('日付は端末ローカル（日本時間の 0:30 も 23:30 もその日）', () => {
    expect(due(recordOf(['2026-12-01T00:30:00', false]))).toBe('2026-12-02');
    expect(due(recordOf(['2026-12-01T23:30:00', false]))).toBe('2026-12-02');
  });

  it('間隔を変えられる（1つだけなら、間違えた翌日以降に正解すると終わる）', () => {
    const short = new IntervalReviewPolicy([2]);
    expect(short.dueOn(recordOf(['2026-12-01T10:00:00', false]))?.toString()).toBe('2026-12-03');
    expect(short.dueOn(recordOf(['2026-12-01T10:00:00', false], ['2026-12-03T10:00:00', true]))).toBeNull();
  });

  it.each([[[]], [[0]], [[1, 2.5]], [[3, -1]]])('間隔 %j は ValidationError', (intervals) => {
    expect(() => new IntervalReviewPolicy(intervals)).toThrow(ValidationError);
  });
});

describe('IntervalReviewPolicy: 「自信なし」の印（PR 20）', () => {
  it('自信なしの正解は間違いと同じに数える（翌日から。進んでいた段階も戻る）。印を外せば普通の正解', () => {
    const unsure = (answerId: string, value: boolean) =>
      AnswerMark.create({ answerId, questionId: question.id, unsure: value, now: new Date('2026-12-20T00:00:00Z') });
    const base = recordOf(['2026-12-01T10:00:00', false], ['2026-12-02T08:00:00', true], ['2026-12-05T08:00:00', true]);
    expect(due(base)).toBe('2026-12-12');
    expect(due(base.withMark(unsure('a-2', true)))).toBe('2026-12-06');
    expect(due(base.withMark(unsure('a-2', true)).withMark(unsure('a-2', false)))).toBe('2026-12-12');
    expect(due(recordOf(['2026-12-01T10:00:00', true]).withMark(unsure('a-0', true)))).toBe('2026-12-02');
  });
});

describe('isDueForReview', () => {
  it('予定日が今日以前なら来ている', () => {
    const record = recordOf(['2026-12-01T10:00:00', false]);
    expect(isDueForReview(policy, record, LocalDate.of(2026, 12, 1))).toBe(false);
    expect(isDueForReview(policy, record, LocalDate.of(2026, 12, 2))).toBe(true);
    expect(isDueForReview(policy, record, LocalDate.of(2026, 12, 9))).toBe(true);
    expect(isDueForReview(policy, recordOf(['2026-12-01T10:00:00', true]), LocalDate.of(2026, 12, 9))).toBe(false);
  });
});

describe('dueForReview', () => {
  it('復習の日が来た問題だけを、渡した問題の順に予定日と一緒に（いまある問題だけ）', () => {
    const [q1, q2, q3, q4] = [1, 2, 3, 4].map((n) => fictionalQuestionModel('GK01', n));
    const gone = fictionalQuestionModel('GK05', 1);
    const records = LearningRecords.from([
      answerTo(q4!, { at: '2026-11-30T10:00:00+09:00', correct: false }), // 予定日 12/1（過ぎている）
      answerTo(q1!, { at: '2026-12-01T10:00:00+09:00', correct: false }), // 予定日 12/2（今日）
      answerTo(q2!, { at: '2026-12-02T10:00:00+09:00', correct: false }), // 予定日 12/3（まだ）
      answerTo(q3!, { at: '2026-12-01T10:00:00+09:00', correct: true }), // 間違えていない
      answerTo(gone, { at: '2026-11-30T10:00:00+09:00', correct: false }), // 取り込みを消した科目
    ]);
    const entries = dueForReview([q1!, q2!, q3!, q4!], records, { policy, today: LocalDate.of(2026, 12, 2) });
    expect(entries.map((e) => [e.question.id, e.dueOn.toString()])).toEqual([
      ['GK01-0001', '2026-12-02'],
      ['GK01-0004', '2026-12-01'],
    ]);
    expect(entries[0]!.record.attemptCount()).toBe(1);
  });
});

describe('ExamDateReviewPolicy', () => {
  const exam = LocalDate.of(2026, 12, 20);
  const capped = new ExamDateReviewPolicy(policy, exam);
  const cappedDue = (record: LearningRecord) => capped.dueOn(record)?.toString() ?? null;

  it('予定日が試験日の前日までなら、もとの方式のまま', () => {
    expect(cappedDue(recordOf(['2026-12-10T10:00:00', false]))).toBe('2026-12-11');
    expect(cappedDue(recordOf(['2026-12-10T10:00:00', false], ['2026-12-11T10:00:00', true]))).toBe('2026-12-14');
    expect(cappedDue(recordOf(['2026-12-01T10:00:00', true]))).toBeNull();
  });

  it('予定日が試験日以降になるなら、試験日の前日に詰める', () => {
    // 12/15 に正解 → もとは 12/22（7日後）。試験日 12/20 の前日 12/19 に詰める
    expect(due(recordOf(['2026-12-10T10:00:00', false], ['2026-12-11T10:00:00', true], ['2026-12-15T10:00:00', true]))).toBe('2026-12-22');
    expect(cappedDue(recordOf(['2026-12-10T10:00:00', false], ['2026-12-11T10:00:00', true], ['2026-12-15T10:00:00', true]))).toBe('2026-12-19');
    // 前日に間違えた → もとは翌日（試験日）。前日に答えたので詰めない
    expect(cappedDue(recordOf(['2026-12-19T10:00:00', false]))).toBe('2026-12-20');
  });

  it('試験日の前日に解いた問題は、同じ日にまた出さない（もとの予定日のまま）', () => {
    const record = recordOf(['2026-12-10T10:00:00', false], ['2026-12-11T10:00:00', true], ['2026-12-15T10:00:00', true], ['2026-12-19T08:00:00', true]);
    expect(cappedDue(record)).toBe('2026-12-22');
    expect(isDueForReview(capped, record, LocalDate.of(2026, 12, 19))).toBe(false);
  });
});

describe('reviewContextFor', () => {
  const record = recordOf(['2026-12-10T10:00:00', false], ['2026-12-11T10:00:00', true], ['2026-12-15T10:00:00', true]);

  it('試験日より前なら試験日に合わせる', () => {
    const context = reviewContextFor(policy, LocalDate.of(2026, 12, 16), LocalDate.of(2026, 12, 20));
    expect(context.today.toString()).toBe('2026-12-16');
    expect(context.policy.dueOn(record)?.toString()).toBe('2026-12-19');
  });

  it('試験日が無い・当日・過ぎた後は、もとの方式のまま', () => {
    expect(reviewContextFor(policy, LocalDate.of(2026, 12, 16), null).policy).toBe(policy);
    expect(reviewContextFor(policy, LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 20)).policy).toBe(policy);
    expect(reviewContextFor(policy, LocalDate.of(2026, 12, 25), LocalDate.of(2026, 12, 20)).policy).toBe(policy);
  });
});
