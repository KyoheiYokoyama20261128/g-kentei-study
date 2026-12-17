import { describe, expect, it } from 'vitest';
import { MockExam } from '../../domain/exam/MockExam';
import { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import type { Question } from '../../domain/question/Question';
import type { QuestionId } from '../../domain/question/QuestionId';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { CorruptDataError } from './errors';
import { mockExamFromRecord, mockExamToRecord } from './MockExamMapper';

const questions = [fictionalQuestionModel('GK01', 3), fictionalQuestionModel('GK04', 17), fictionalQuestionModel('GK06', 20)];
const byId = new Map<QuestionId, Question>(questions.map((q) => [q.id, q]));
const at = (minute: number) => new Date(Date.UTC(2026, 11, 17, 3, minute));

function exam(): MockExam {
  return MockExam.start({
    id: 'exam-uuid',
    preset: { questionCount: 3, timeLimitMs: 20 * 60_000 },
    questionIds: questions.map((q) => q.id),
    choiceOrders: [ChoiceOrder.parse('cabd'), ChoiceOrder.identity(), ChoiceOrder.parse('dcba')],
    now: at(0),
  })
    .select('b', at(1))
    .toggleFlag(at(1))
    .moveTo(2, 45_000, at(2));
}

describe('mockExamToRecord / mockExamFromRecord', () => {
  it('保存して読むと同じ模試に戻る（設計どおりの欄）', () => {
    const record = mockExamToRecord(exam());
    expect(record).toEqual({
      id: 'exam-uuid',
      kind: 'mock',
      preset: { questionCount: 3, timeLimitMs: 1_200_000 },
      questionIds: ['GK01-0003', 'GK04-0017', 'GK06-0020'],
      choiceOrders: ['cabd', 'abcd', 'dcba'],
      selections: ['b', null, null],
      flagged: [true, false, false],
      timeSpentMs: [45_000, 0, 0],
      position: 2,
      startedAt: '2026-12-17T03:00:00.000Z',
      updatedAt: '2026-12-17T03:02:00.000Z',
      finishedAt: null,
      outcomes: null,
    });
    const restored = mockExamFromRecord(structuredClone(record));
    expect(restored.toSnapshot()).toEqual(exam().toSnapshot());
    expect(restored.choiceOrders.map(String)).toEqual(['cabd', 'abcd', 'dcba']);
  });

  it('終わった模試（採点の結果）も戻る', () => {
    const finished = exam().finish(at(5), 10_000, byId);
    const record = mockExamToRecord(finished);
    expect(record.finishedAt).toBe('2026-12-17T03:05:00.000Z');
    expect(record.outcomes).toHaveLength(3);
    expect(mockExamFromRecord(structuredClone(record)).toSnapshot()).toEqual(finished.toSnapshot());
  });

  it('レコードに教材の文の欄が無い（問題 ID・記号・時刻・数値だけ）', () => {
    const text = JSON.stringify(mockExamToRecord(exam().finish(at(5), 0, byId)));
    for (const q of questions) {
      expect(text).not.toContain(q.stem);
      expect(text).not.toContain(q.choices[0]!.text);
    }
  });

  it.each([
    ['形が違う', 'x'],
    ['種類が違う', { kind: 'practice' }],
    ['ID が無い', { id: undefined }],
    ['長さの形が違う', { preset: 29 }],
    ['制限時間が無い', { preset: { questionCount: 3 } }],
    ['問題の数が 0', { preset: { questionCount: 0, timeLimitMs: 1 } }],
    ['問題 ID の形が違う', { questionIds: ['GK01-0003', 'x', 'GK06-0020'] }],
    ['選択肢の順が違う', { choiceOrders: ['aabc', 'abcd', 'abcd'] }],
    ['選んだ肢の記号が違う', { selections: ['e', null, null] }],
    ['選んだ肢の数が違う', { selections: ['a'] }],
    ['見直すの印が真偽値でない', { flagged: [1, 0, 0] }],
    ['表示していた時間が負', { timeSpentMs: [-1, 0, 0] }],
    ['表示していた時間が数でない', { timeSpentMs: ['1', 0, 0] }],
    ['位置が範囲の外', { position: 3 }],
    ['日時が違う', { updatedAt: 'now' }],
    ['終わった日時が無い', { finishedAt: undefined }],
    ['採点の結果が無い', { outcomes: undefined }],
    ['途中なのに採点の結果がある', { outcomes: ['correct', 'wrong', 'unanswered'] }],
    ['採点の結果の形が違う', { finishedAt: '2026-12-17T03:05:00.000Z', outcomes: ['right', 'wrong', 'unanswered'] }],
  ])('%s なら CorruptDataError（文言は項目の名前だけ）', (_, change) => {
    const raw = typeof change === 'string' ? change : { ...mockExamToRecord(exam()), ...change };
    let error: unknown = null;
    try {
      mockExamFromRecord(raw);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(CorruptDataError);
    expect((error as Error).message).toMatch(/^mockExam/);
    expect((error as Error).message).not.toMatch(/aabc|right/);
  });
});
