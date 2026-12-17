import { describe, expect, it } from 'vitest';
import { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import { QuizSession } from '../../domain/quiz/QuizSession';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { SequenceRandom } from '../../testing/SeededRandom';
import { testCriteria } from '../../testing/quizSessions';
import { CorruptDataError } from './errors';
import { criteriaFromRaw, criteriaToRecord, sessionFromRecord, sessionToRecord } from './QuizSessionMapper';

const questions = [3, 17, 20].map((n) => fictionalQuestionModel('GK02', n));
const criteria = testCriteria({ subjects: ['GK02'], status: 'unanswered', order: 'shuffled', limit: 10 });

function session(): QuizSession {
  const started = QuizSession.start({
    id: 'session-uuid',
    criteria,
    questionIds: questions.map((q) => q.id),
    choiceOrders: [ChoiceOrder.parse('cabd'), ChoiceOrder.identity(), ChoiceOrder.shuffled(new SequenceRandom([0.1, 0.9, 0.5]))],
    now: new Date('2026-12-17T03:00:00.000Z'),
  });
  return started
    .answer(answerTo(questions[0]!, { at: '2026-12-17T03:01:00.000Z', id: 'answer-uuid', correct: false }), new Date('2026-12-17T03:01:00.000Z'))
    .next(new Date('2026-12-17T03:02:00.000Z'))
    .skip(new Date('2026-12-17T03:03:00.000Z'));
}

describe('sessionToRecord / sessionFromRecord', () => {
  it('保存して読むと同じセッションに戻る（設計どおりの欄）', () => {
    const record = sessionToRecord(session());
    expect(record).toMatchObject({
      id: 'session-uuid',
      kind: 'practice',
      criteria: { subjects: ['GK02'], difficulties: [], status: 'unanswered', order: 'shuffled', limit: 10 },
      questionIds: ['GK02-0003', 'GK02-0017', 'GK02-0020'],
      results: [{ kind: 'answered', answerId: 'answer-uuid', isCorrect: false }, { kind: 'skipped' }, null],
      position: 2,
      startedAt: '2026-12-17T03:00:00.000Z',
      updatedAt: '2026-12-17T03:03:00.000Z',
      finishedAt: null,
    });
    expect(record.choiceOrders[0]).toBe('cabd');
    expect(record.choiceOrders[1]).toBe('abcd');
    const restored = sessionFromRecord(structuredClone(record));
    expect(restored.toSnapshot()).toEqual(session().toSnapshot());
    expect(restored.choiceOrders.map(String)).toEqual(session().choiceOrders.map(String));
  });

  it('やり直しの元を保存して戻す。項目の無いレコード（PR 7 の版）は null として読む', () => {
    const retry = QuizSession.start({
      id: 'retry-uuid',
      criteria,
      retryOf: { sessionId: 'session-uuid', which: 'skipped' },
      questionIds: [questions[0]!.id],
      choiceOrders: [ChoiceOrder.identity()],
      now: new Date('2026-12-17T05:00:00.000Z'),
    });
    const record = sessionToRecord(retry);
    expect(record.retryOf).toEqual({ sessionId: 'session-uuid', which: 'skipped' });
    expect(sessionFromRecord(structuredClone(record)).retryOf).toEqual({ sessionId: 'session-uuid', which: 'skipped' });
    expect(sessionToRecord(session()).retryOf).toBeNull();
    const older: Record<string, unknown> = { ...sessionToRecord(session()) };
    delete older.retryOf;
    expect(sessionFromRecord(older).retryOf).toBeNull();
  });

  it('終わったセッションも戻る', () => {
    const finished = session().finish(new Date('2026-12-17T04:00:00.000Z'));
    expect(sessionFromRecord(sessionToRecord(finished)).finishedAt).toEqual(new Date('2026-12-17T04:00:00.000Z'));
  });

  it.each([
    ['形が違う', 'x'],
    ['種類が違う', { kind: 'mock' }],
    ['条件の科目が違う', { criteria: { ...criteriaToRecord(criteria), subjects: ['GK09'] } }],
    ['条件が無い', { criteria: undefined }],
    ['問題 ID の形が違う', { questionIds: ['GK02-0003', 'x', 'GK02-0020'] }],
    ['選択肢の順が違う', { choiceOrders: ['aabc', 'abcd', 'abcd'] }],
    ['選択肢の順の数が違う', { choiceOrders: ['abcd'] }],
    ['結果の形が違う', { results: [{ kind: 'guessed' }, null, null] }],
    ['結果の正誤が無い', { results: [{ kind: 'answered', answerId: 'a', chosenKey: 'b' }, null, null] }],
    ['位置が範囲の外', { position: 5 }],
    ['やり直しの元の形が違う', { retryOf: 'session-0' }],
    ['やり直しの元の種類が違う', { retryOf: { sessionId: 'session-0', which: 'all' } }],
    ['日時が違う', { updatedAt: 'now' }],
    ['終わった日時が無い', { finishedAt: undefined }],
  ])('%s なら CorruptDataError（文言は項目の名前だけ）', (_, change) => {
    const raw = typeof change === 'string' ? change : { ...sessionToRecord(session()), ...change };
    let error: unknown = null;
    try {
      sessionFromRecord(raw);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(CorruptDataError);
    expect((error as Error).message).toMatch(/^session/);
    expect((error as Error).message).not.toMatch(/aabc|GK09/);
  });
});

describe('criteriaFromRaw', () => {
  it('往復で同じ条件', () => {
    expect(criteriaFromRaw(criteriaToRecord(criteria), 'settings.lastCriteria')).toEqual(criteria);
  });

  it('形が違えば CorruptDataError（path を付ける）', () => {
    expect(() => criteriaFromRaw({ ...criteriaToRecord(criteria), limit: 0 }, 'settings.lastCriteria')).toThrow(/^settings\.lastCriteria/);
    expect(() => criteriaFromRaw(null, 'settings.lastCriteria')).toThrow(CorruptDataError);
  });
});
