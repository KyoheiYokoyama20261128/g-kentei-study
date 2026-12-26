import { describe, expect, it } from 'vitest';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { SeededRandom } from '../../testing/SeededRandom';
import { ChoiceOrder } from '../question/ChoiceOrder';
import { QuestionId } from '../question/QuestionId';
import { DomainError, ValidationError } from '../shared/errors';
import { LocalDate } from '../shared/LocalDate';
import { quizCriteria } from './QuizCriteria';
import { QuizSession, TIME_BOX_MAX_GAP_MS } from './QuizSession';

const questions = [1, 2, 3].map((n) => fictionalQuestionModel('GK01', n));
const criteria = quizCriteria({ subjects: ['GK01'], difficulties: [], status: 'all', order: 'sequential', limit: 3 });
const t = (minute: number) => new Date(Date.UTC(2026, 11, 17, 0, minute));

function started(): QuizSession {
  return QuizSession.start({
    id: 'session-1',
    criteria,
    questionIds: questions.map((q) => q.id),
    choiceOrders: questions.map(() => ChoiceOrder.shuffled(new SeededRandom(7))),
    now: t(0),
  });
}

describe('QuizSession', () => {
  it('isTodayMenuStartedOn: その日（端末ローカル）に始めた今日のメニューか', () => {
    const start = (status: 'today' | 'all') =>
      QuizSession.start({
        id: 'session-1',
        criteria: quizCriteria({ subjects: [], difficulties: [], status, order: 'sequential', limit: 3 }),
        questionIds: questions.map((q) => q.id),
        choiceOrders: questions.map(() => ChoiceOrder.identity()),
        // 日本時間 12/17 23:30（UTC では 12/17 14:30）
        now: new Date('2026-12-17T14:30:00.000Z'),
      });
    expect(start('today').isTodayMenuStartedOn(LocalDate.of(2026, 12, 17))).toBe(true);
    expect(start('today').isTodayMenuStartedOn(LocalDate.of(2026, 12, 18))).toBe(false);
    expect(start('all').isTodayMenuStartedOn(LocalDate.of(2026, 12, 17))).toBe(false);
  });

  it('始めると最初の問題・結果なし・終わっていない', () => {
    const session = started();
    expect(session.currentId()).toBe('GK01-0001');
    expect(session.currentResult()).toBeNull();
    expect(session.isFinished()).toBe(false);
    expect(session.isLast()).toBe(false);
    expect(session.progress()).toEqual({ total: 3, answered: 0, correct: 0, skipped: 0 });
    expect(session.startedAt).toEqual(t(0));
  });

  it('答える → 位置はそのまま結果が入る → 次へで進む', () => {
    const answer = answerTo(questions[0]!, { at: t(1), correct: true, id: 'a1', sessionId: 'session-1' });
    const answered = started().answer(answer, t(1));
    expect(answered.position).toBe(0);
    expect(answered.currentResult()).toEqual({ kind: 'answered', answerId: 'a1', chosenKey: answer.chosenKey, isCorrect: true });
    expect(answered.updatedAt).toEqual(t(1));

    const moved = answered.next(t(2));
    expect(moved.currentId()).toBe('GK01-0002');
    expect(moved.currentResult()).toBeNull();
    expect(moved.updatedAt).toEqual(t(2));
  });

  it('元のセッションは変わらない（不変）', () => {
    const session = started();
    session.answer(answerTo(questions[0]!, { at: t(1) }), t(1));
    expect(session.currentResult()).toBeNull();
    expect(Object.isFrozen(session.results)).toBe(true);
  });

  it('とばすと記録せずに次へ。最後の問題を答えて次へで終わる', () => {
    let session = started().skip(t(1));
    expect(session.currentId()).toBe('GK01-0002');
    session = session.answer(answerTo(questions[1]!, { at: t(2), correct: false }), t(2)).next(t(3));
    expect(session.isLast()).toBe(true);
    session = session.answer(answerTo(questions[2]!, { at: t(4), correct: true }), t(4)).next(t(5));
    expect(session.isFinished()).toBe(true);
    expect(session.finishedAt).toEqual(t(5));
    expect(session.position).toBe(2);
    expect(session.progress()).toEqual({ total: 3, answered: 2, correct: 1, skipped: 1 });
    expect(session.skippedIds()).toEqual(['GK01-0001']);
    expect(session.wrongIds()).toEqual(['GK01-0002']);
  });

  it('最後の問題をとばしても終わる', () => {
    const session = started().skip(t(1)).skip(t(2)).skip(t(3));
    expect(session.isFinished()).toBe(true);
    expect(session.skippedIds()).toHaveLength(3);
  });

  it('答えは変えられない・違う問題の回答は入らない・答えずに次へは進めない', () => {
    const answered = started().answer(answerTo(questions[0]!, { at: t(1) }), t(1));
    expect(() => answered.answer(answerTo(questions[0]!, { at: t(2) }), t(2))).toThrow(DomainError);
    expect(() => answered.skip(t(2))).toThrow(DomainError);
    expect(() => started().answer(answerTo(questions[1]!, { at: t(1) }), t(1))).toThrow(DomainError);
    expect(() => started().next(t(1))).toThrow(DomainError);
  });

  it('取り消すと同じ問題の答える前に戻り、答え直せる。答えていない・次へ進んだ後は取り消せない（PR 32）', () => {
    const answered = started().answer(answerTo(questions[0]!, { at: t(1), correct: false }), t(1));
    const retracted = answered.retract(t(2));
    expect(retracted.position).toBe(0);
    expect(retracted.currentResult()).toBeNull();
    expect(retracted.updatedAt).toEqual(t(2));
    const again = retracted.answer(answerTo(questions[0]!, { at: t(3), correct: true }), t(3));
    expect(again.progress()).toMatchObject({ answered: 1, correct: 1 });
    expect(() => started().retract(t(1))).toThrow(DomainError);
    expect(() => again.next(t(4)).retract(t(5))).toThrow(DomainError);
    expect(() => answered.finish(t(4)).retract(t(5))).toThrow(DomainError);
  });

  it('終わった演習は操作できない。finish は何度でも同じ', () => {
    const finished = started().finish(t(9));
    expect(finished.isFinished()).toBe(true);
    expect(finished.finish(t(10))).toBe(finished);
    expect(() => finished.answer(answerTo(questions[0]!, { at: t(10) }), t(10))).toThrow(DomainError);
    expect(() => finished.skip(t(10))).toThrow(DomainError);
    expect(() => finished.next(t(10))).toThrow(DomainError);
  });

  describe('時間で区切る演習（PR 31）', () => {
    const at = (seconds: number) => new Date(t(0).getTime() + seconds * 1000);
    const boxed = () =>
      QuizSession.start({ id: 's', criteria, questionIds: questions.map((q) => q.id), choiceOrders: questions.map(() => ChoiceOrder.identity()), now: at(0), timeLimitMs: 100_000 });
    const reply = (session: QuizSession, seconds: number) => session.answer(answerTo(questions[session.position]!, { at: at(seconds) }), at(seconds));

    it('操作のたびに使った時間を足し、時間が来た後の次へで終わる。出していない問題は除く', () => {
      const first = reply(boxed(), 40);
      expect(first.timeBox).toEqual({ limitMs: 100_000, spentMs: 40_000 });
      const second = reply(first.next(at(60)), 99);
      expect(second.isTimeUp()).toBe(false);
      const finished = second.next(at(100)); // 解説を読んでいる間に来ても終わる
      expect(finished.isTimeUp()).toBe(true);
      expect(finished.finishedAt).toEqual(at(100));
      expect(finished.questionIds).toEqual(['GK01-0001', 'GK01-0002']);
      expect(finished.progress()).toEqual({ total: 2, answered: 2, correct: 2, skipped: 0 });
      expect(QuizSession.restore(finished.toSnapshot()).toSnapshot()).toEqual(finished.toSnapshot());
    });

    it('時間が来ても答えられる。とばしても終わる', () => {
      const answered = reply(boxed(), 110);
      expect(answered.isTimeUp()).toBe(true);
      expect(answered.isFinished()).toBe(false);
      expect(boxed().skip(at(110))).toMatchObject({ questionIds: ['GK01-0001'], finishedAt: at(110) });
    });

    it('1回の操作の間は上限までしか数えない（閉じていた時間）。時計が戻っても減らない', () => {
      const long = QuizSession.start({ id: 's', criteria, questionIds: questions.map((q) => q.id), choiceOrders: questions.map(() => ChoiceOrder.identity()), now: at(0), timeLimitMs: 300_000 });
      const resumed = long.skip(at(24 * 3600));
      expect(resumed.timeBox?.spentMs).toBe(TIME_BOX_MAX_GAP_MS);
      expect(resumed.skip(at(0)).timeBox?.spentMs).toBe(TIME_BOX_MAX_GAP_MS);
    });

    it('時間より先に問題が無くなれば、ふつうに終わる。ふつうの演習は時間で終わらない', () => {
      const done = boxed().skip(at(1)).skip(at(2)).skip(at(3));
      expect(done.isFinished()).toBe(true);
      expect(done.isTimeUp()).toBe(false);
      expect(started().skip(t(500)).isFinished()).toBe(false);
      expect(started().timeBox).toBeNull();
    });

    it('区切りの値を確かめる', () => {
      expect(() => QuizSession.restore({ ...boxed().toSnapshot(), timeBox: { limitMs: 0, spentMs: 0 } })).toThrow(ValidationError);
      expect(() => QuizSession.restore({ ...boxed().toSnapshot(), timeBox: { limitMs: 1, spentMs: -1 } })).toThrow(ValidationError);
    });
  });

  it('やり直しの演習は元の演習を持つ（条件から始めたら null）', () => {
    expect(started().retryOf).toBeNull();
    const retry = QuizSession.start({
      id: 'session-2',
      criteria,
      retryOf: { sessionId: 'session-1', which: 'wrong' },
      questionIds: [questions[1]!.id],
      choiceOrders: [ChoiceOrder.identity()],
      now: t(10),
    });
    expect(retry.retryOf).toEqual({ sessionId: 'session-1', which: 'wrong' });
    expect(QuizSession.restore(retry.toSnapshot()).retryOf).toEqual({ sessionId: 'session-1', which: 'wrong' });
  });

  it('選択肢の表示の順は始めたときのまま（保存した形から戻しても同じ）', () => {
    const session = started().answer(answerTo(questions[0]!, { at: t(1) }), t(1));
    const restored = QuizSession.restore(session.toSnapshot());
    expect(restored.currentOrder().toString()).toBe(session.currentOrder().toString());
    expect(restored.toSnapshot()).toEqual(session.toSnapshot());
  });

  describe('restore の検証', () => {
    const snapshot = () => started().toSnapshot();
    it.each([
      ['ID が空', { id: ' ' }],
      ['問題が0問', { questionIds: [], choiceOrders: [], results: [] }],
      ['同じ問題が2回', { questionIds: [QuestionId.parse('GK01-0001'), QuestionId.parse('GK01-0001'), QuestionId.parse('GK01-0002')] }],
      ['選択肢の順の数が違う', { choiceOrders: [ChoiceOrder.identity()] }],
      ['結果の数が違う', { results: [null] }],
      ['位置が範囲の外', { position: 3 }],
      ['位置が小数', { position: 0.5 }],
      ['結果の形が違う', { results: [{ kind: 'answered', answerId: '', chosenKey: 'a', isCorrect: true }, null, null] }],
      ['日時が壊れている', { updatedAt: new Date('x') }],
      ['やり直しの元の形が違う', { retryOf: { sessionId: 's0', which: 'all' } }],
      ['やり直しの元の ID が空', { retryOf: { sessionId: '', which: 'wrong' } }],
    ])('%s なら ValidationError', (_, change) => {
      expect(() => QuizSession.restore({ ...snapshot(), ...(change as object) })).toThrow(ValidationError);
    });

    it('問題 ID の形が違えば ValidationError', () => {
      const ids = ['GK01-0001', 'GK9-1', 'GK01-0003'] as unknown as QuestionId[];
      expect(() => QuizSession.restore({ ...snapshot(), questionIds: ids })).toThrow(ValidationError);
    });
  });
});
