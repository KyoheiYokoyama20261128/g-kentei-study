import { compareAnswers, type Answer } from '../../domain/learning/Answer';
import type { LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import type { QuestionId } from '../../domain/question/QuestionId';

/** メモリに持つ LearningRecordRepository（テスト・開発用。design.md 3.1） */
export class InMemoryLearningRecordRepository implements LearningRecordRepository {
  private readonly answers = new Map<string, Answer>();
  private readonly listeners = new Set<() => void>();

  async addAnswer(answer: Answer): Promise<void> {
    this.answers.set(answer.id, answer);
    for (const listener of [...this.listeners]) listener();
  }

  async findAnswers(): Promise<Answer[]> {
    return [...this.answers.values()].sort(compareAnswers);
  }

  async findAnswersOf(id: QuestionId): Promise<Answer[]> {
    return (await this.findAnswers()).filter((a) => a.questionId === id);
  }

  /** メモリのレコードは壊れないので、いつも 0 */
  async takeSkippedCount(): Promise<number> {
    return 0;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
