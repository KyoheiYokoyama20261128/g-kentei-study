import { ChoiceOrder } from '../domain/question/ChoiceOrder';
import type { QuestionId } from '../domain/question/QuestionId';
import { quizCriteria, type QuizCriteria } from '../domain/quiz/QuizCriteria';
import { QuizSession } from '../domain/quiz/QuizSession';

/** テスト用の出題条件（すべての科目・順番どおり・すべて） */
export function testCriteria(change: Partial<QuizCriteria> = {}): QuizCriteria {
  return quizCriteria({ subjects: [], difficulties: [], status: 'all', order: 'sequential', limit: null, ...change });
}

/** テスト用の演習のセッション（選択肢は教材の順） */
export function sessionOf(id: string, questionIds: readonly QuestionId[], at: Date | string, criteria = testCriteria()): QuizSession {
  return QuizSession.start({ id, criteria, questionIds, choiceOrders: questionIds.map(() => ChoiceOrder.identity()), now: new Date(at) });
}
