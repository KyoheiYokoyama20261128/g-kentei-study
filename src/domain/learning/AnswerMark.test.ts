import { describe, expect, it } from 'vitest';
import { QuestionId } from '../question/QuestionId';
import { ValidationError } from '../shared/errors';
import { AnswerMark, latestMarks } from './AnswerMark';

const questionId = QuestionId.parse('GK02-0003');
const at = (iso: string) => new Date(iso);

describe('AnswerMark', () => {
  it('印を付ける・外すと、そのときの時刻で作る（外しても残す）', () => {
    const on = AnswerMark.create({ answerId: 'a-1', questionId, unsure: true, now: at('2026-12-17T03:00:00Z') });
    const off = AnswerMark.create({ answerId: 'a-1', questionId, unsure: false, now: at('2026-12-17T04:00:00Z') });
    expect(on.toSnapshot()).toEqual({ answerId: 'a-1', questionId, unsure: true, updatedAt: at('2026-12-17T03:00:00Z') });
    expect(off.unsure).toBe(false);
  });

  it('保存した形から戻す。形が違えば ValidationError', () => {
    const snapshot = { answerId: 'a-1', questionId, unsure: true, updatedAt: at('2026-12-17T03:00:00Z') };
    expect(AnswerMark.restore(snapshot).toSnapshot()).toEqual(snapshot);
    expect(() => AnswerMark.restore({ ...snapshot, answerId: ' ' })).toThrow(ValidationError);
    expect(() => AnswerMark.restore({ ...snapshot, questionId: 'GK9-1' as QuestionId })).toThrow(ValidationError);
    expect(() => AnswerMark.restore({ ...snapshot, unsure: 'yes' as unknown as boolean })).toThrow(ValidationError);
    expect(() => AnswerMark.restore({ ...snapshot, updatedAt: new Date('x') })).toThrow(ValidationError);
  });

  it('時刻は写しを持つ（元の Date を書き換えても変わらない）', () => {
    const now = at('2026-12-17T03:00:00Z');
    const mark = AnswerMark.create({ answerId: 'a-1', questionId, unsure: true, now });
    now.setFullYear(2000);
    expect(mark.updatedAt.toISOString()).toBe('2026-12-17T03:00:00.000Z');
  });
});

describe('latestMarks', () => {
  it('同じ回答の印は後から更新したものを使う（同じ時刻なら後ろのもの）', () => {
    const marks = latestMarks([
      AnswerMark.create({ answerId: 'a-1', questionId, unsure: false, now: at('2026-12-17T04:00:00Z') }),
      AnswerMark.create({ answerId: 'a-1', questionId, unsure: true, now: at('2026-12-17T03:00:00Z') }),
      AnswerMark.create({ answerId: 'a-2', questionId, unsure: false, now: at('2026-12-17T03:00:00Z') }),
      AnswerMark.create({ answerId: 'a-2', questionId, unsure: true, now: at('2026-12-17T03:00:00Z') }),
    ]);
    expect(marks.get('a-1')?.unsure).toBe(false);
    expect(marks.get('a-2')?.unsure).toBe(true);
  });
});
