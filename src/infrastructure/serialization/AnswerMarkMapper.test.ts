import { describe, expect, it } from 'vitest';
import { AnswerMark } from '../../domain/learning/AnswerMark';
import { QuestionId } from '../../domain/question/QuestionId';
import { answerMarkFromRecord, answerMarkToRecord } from './AnswerMarkMapper';
import { CorruptDataError } from './errors';

const mark = AnswerMark.create({ answerId: 'answer-uuid', questionId: QuestionId.parse('GK02-0003'), unsure: true, now: new Date('2026-12-17T03:04:05.000Z') });

describe('answerMarkToRecord / answerMarkFromRecord', () => {
  it('保存して読むと同じ印に戻る（設計どおりの欄・日時は UTC の ISO 8601）', () => {
    const record = answerMarkToRecord(mark);
    expect(record).toEqual({ answerId: 'answer-uuid', questionId: 'GK02-0003', unsure: true, updatedAt: '2026-12-17T03:04:05.000Z' });
    expect(answerMarkFromRecord(structuredClone(record)).toSnapshot()).toEqual(mark.toSnapshot());
    expect(answerMarkFromRecord({ ...record, unsure: false }).unsure).toBe(false);
  });

  it.each([
    ['形が違う', 'x'],
    ['回答 ID が無い', { answerId: undefined }],
    ['回答 ID が空', { answerId: '' }],
    ['問題 ID の形が違う', { questionId: 'GK07-0001' }],
    ['印が真偽値でない', { unsure: 'true' }],
    ['日時が違う', { updatedAt: 'yesterday' }],
  ])('%s なら CorruptDataError', (_, change) => {
    const raw = typeof change === 'string' ? change : { ...answerMarkToRecord(mark), ...change };
    expect(() => answerMarkFromRecord(raw)).toThrow(CorruptDataError);
  });
});
