import { describe, expect, it } from 'vitest';
import { QuestionId } from '../question/QuestionId';
import { ValidationError } from '../shared/errors';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { AnswerMark, latestMarks, withoutRetracted } from './AnswerMark';

const questionId = QuestionId.parse('GK02-0003');
const at = (iso: string) => new Date(iso);

describe('AnswerMark', () => {
  it('印を付ける・外すと、そのときの時刻で作る（外しても残す）', () => {
    const on = AnswerMark.create({ answerId: 'a-1', questionId, unsure: true, now: at('2026-12-17T03:00:00Z') });
    const off = AnswerMark.create({ answerId: 'a-1', questionId, unsure: false, now: at('2026-12-17T04:00:00Z') });
    expect(on.toSnapshot()).toEqual({ answerId: 'a-1', questionId, unsure: true, retracted: false, updatedAt: at('2026-12-17T03:00:00Z') });
    expect(off.unsure).toBe(false);
  });

  it('保存した形から戻す。形が違えば ValidationError', () => {
    const snapshot = { answerId: 'a-1', questionId, unsure: true, retracted: true, updatedAt: at('2026-12-17T03:00:00Z') };
    expect(AnswerMark.restore(snapshot).toSnapshot()).toEqual(snapshot);
    expect(() => AnswerMark.restore({ ...snapshot, answerId: ' ' })).toThrow(ValidationError);
    expect(() => AnswerMark.restore({ ...snapshot, questionId: 'GK9-1' as QuestionId })).toThrow(ValidationError);
    expect(() => AnswerMark.restore({ ...snapshot, unsure: 'yes' as unknown as boolean })).toThrow(ValidationError);
    expect(() => AnswerMark.restore({ ...snapshot, retracted: 1 as unknown as boolean })).toThrow(ValidationError);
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

describe('withoutRetracted', () => {
  it('取り消した回答だけを除く（「自信なし」の印・後から更新した印を見る。PR 32）', () => {
    const question = fictionalQuestionModel('GK02', 3);
    const answers = ['a-1', 'a-2', 'a-3'].map((id) => answerTo(question, { at: '2026-12-17T03:00:00Z', id }));
    const mark = (answerId: string, retracted: boolean, time: string) => AnswerMark.create({ answerId, questionId, unsure: true, retracted, now: at(time) });
    const marks = [mark('a-1', true, '2026-12-17T03:01:00Z'), mark('a-2', false, '2026-12-17T03:01:00Z'), mark('a-3', false, '2026-12-17T03:02:00Z'), mark('a-3', true, '2026-12-17T03:01:00Z')];
    expect(withoutRetracted(answers, marks).map((a) => a.id)).toEqual(['a-2', 'a-3']);
  });
});
