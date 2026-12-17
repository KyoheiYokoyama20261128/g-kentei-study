import { describe, expect, it } from 'vitest';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { answerFromRecord, answerToRecord } from './AnswerMapper';
import { CorruptDataError } from './errors';

const answer = answerTo(fictionalQuestionModel('GK02', 3), {
  at: '2026-12-17T03:04:05.000Z',
  correct: false,
  id: 'answer-uuid',
  elapsedMs: 41_250,
  sessionId: 'session-uuid',
});

describe('answerToRecord / answerFromRecord', () => {
  it('保存して読むと同じ回答に戻る（設計どおりの欄・日時は UTC の ISO 8601）', () => {
    const record = answerToRecord(answer);
    expect(record).toEqual({
      id: 'answer-uuid',
      questionId: 'GK02-0003',
      chosenKey: answer.chosenKey,
      isCorrect: false,
      answeredAt: '2026-12-17T03:04:05.000Z',
      elapsedMs: 41_250,
      mode: 'practice',
      sessionId: 'session-uuid',
    });
    expect(answerFromRecord(structuredClone(record)).toSnapshot()).toEqual(answer.toSnapshot());
    expect(answerFromRecord({ ...record, sessionId: null }).sessionId).toBeNull();
  });

  it.each([
    ['形が違う', 'x'],
    ['問題 ID の形が違う', { questionId: 'GK07-0001' }],
    ['肢の記号が違う', { chosenKey: 'e' }],
    ['正誤が真偽値でない', { isCorrect: 'true' }],
    ['日時が違う', { answeredAt: 'yesterday' }],
    ['所要時間が範囲の外', { elapsedMs: -1 }],
    ['答えた場所が違う', { mode: 'exam' }],
    ['sessionId が無い', { sessionId: undefined }],
  ])('%s なら CorruptDataError（文言は項目の名前だけ）', (_, change) => {
    const raw = typeof change === 'string' ? change : { ...answerToRecord(answer), ...change };
    expect(() => answerFromRecord(raw)).toThrow(CorruptDataError);
    try {
      answerFromRecord(raw);
    } catch (e) {
      expect((e as Error).message).toMatch(/^answer/);
    }
  });
});
