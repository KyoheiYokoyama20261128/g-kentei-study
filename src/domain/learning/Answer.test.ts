import { describe, expect, it } from 'vitest';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { QuestionId } from '../question/QuestionId';
import { ValidationError } from '../shared/errors';
import { Answer, ELAPSED_MAX_MS, compareAnswers } from './Answer';

const question = fictionalQuestionModel('GK02', 3);
const wrong = (['a', 'b', 'c', 'd'] as const).find((k) => k !== question.correctKey)!;
const NOW = new Date('2026-12-17T03:00:00.000Z');

const create = (overrides: Partial<Parameters<typeof Answer.create>[0]> = {}) =>
  Answer.create({ id: 'a1', question, chosenKey: question.correctKey, now: NOW, elapsedMs: 12_345, mode: 'practice', sessionId: 's1', ...overrides });

describe('Answer.create', () => {
  it('正誤は問題で決める（選んだ肢は教材の記号のまま）', () => {
    expect(create().isCorrect).toBe(true);
    const answer = create({ chosenKey: wrong });
    expect(answer.isCorrect).toBe(false);
    expect(answer.chosenKey).toBe(wrong);
    expect(answer.questionId).toBe(QuestionId.of('GK02', 3));
  });

  it('所要時間は 0〜10分の整数に丸める', () => {
    expect(create({ elapsedMs: 1234.6 }).elapsedMs).toBe(1235);
    expect(create({ elapsedMs: -5 }).elapsedMs).toBe(0);
    expect(create({ elapsedMs: Number.NaN }).elapsedMs).toBe(0);
    expect(create({ elapsedMs: 3 * 60 * 60_000 }).elapsedMs).toBe(ELAPSED_MAX_MS);
  });

  it('日時は写しを持つ（外から変えられない）', () => {
    const now = new Date(NOW.getTime());
    const answer = create({ now });
    now.setFullYear(2000);
    expect(answer.answeredAt.toISOString()).toBe(NOW.toISOString());
  });
});

describe('Answer.restore', () => {
  it('toSnapshot から作り直すと同じ内容になる', () => {
    const answer = create();
    expect(Answer.restore(answer.toSnapshot()).toSnapshot()).toEqual(answer.toSnapshot());
  });

  it('形が違えば ValidationError', () => {
    const base = create().toSnapshot();
    expect(() => Answer.restore({ ...base, id: ' ' })).toThrow(ValidationError);
    expect(() => Answer.restore({ ...base, chosenKey: 'e' as never })).toThrow(ValidationError);
    expect(() => Answer.restore({ ...base, questionId: 'GK09-0001' as never })).toThrow(ValidationError);
    expect(() => Answer.restore({ ...base, elapsedMs: ELAPSED_MAX_MS + 1 })).toThrow(ValidationError);
    expect(() => Answer.restore({ ...base, elapsedMs: 1.5 })).toThrow(ValidationError);
    expect(() => Answer.restore({ ...base, mode: 'exam' as never })).toThrow(ValidationError);
    expect(() => Answer.restore({ ...base, answeredAt: new Date('x') })).toThrow(ValidationError);
    expect(() => Answer.restore({ ...base, isCorrect: 'yes' as never })).toThrow(ValidationError);
  });
});

describe('compareAnswers', () => {
  it('時刻の順、同じ時刻なら ID の順', () => {
    const early = create({ id: 'z', now: new Date('2026-12-17T01:00:00Z') });
    const lateB = create({ id: 'b' });
    const lateA = create({ id: 'a' });
    expect([lateB, early, lateA].sort(compareAnswers).map((a) => a.id)).toEqual(['z', 'a', 'b']);
  });
});
