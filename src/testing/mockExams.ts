import { MockExam, type MockExamPreset } from '../domain/exam/MockExam';
import { ChoiceOrder } from '../domain/question/ChoiceOrder';
import type { QuestionId } from '../domain/question/QuestionId';

/** テスト用の模試の長さ（2問・20分） */
export const TEST_PRESET: MockExamPreset = { questionCount: 2, timeLimitMs: 20 * 60_000 };

/** テスト用の模試（選択肢は教材の順） */
export function mockExamOf(id: string, questionIds: readonly QuestionId[], at: Date | string, preset: MockExamPreset = TEST_PRESET): MockExam {
  return MockExam.start({ id, preset, questionIds, choiceOrders: questionIds.map(() => ChoiceOrder.identity()), now: new Date(at) });
}
