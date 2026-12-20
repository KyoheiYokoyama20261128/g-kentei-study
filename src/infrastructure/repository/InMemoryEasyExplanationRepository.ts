import type { EasyExplanation } from '../../domain/question/EasyExplanation';
import type { EasyExplanationRepository } from '../../domain/question/EasyExplanationRepository';
import type { QuestionId } from '../../domain/question/QuestionId';

/** メモリに持つ EasyExplanationRepository（テスト・開発用。design.md 4.9） */
export class InMemoryEasyExplanationRepository implements EasyExplanationRepository {
  private readonly explanations = new Map<QuestionId, EasyExplanation>();
  private readonly listeners = new Set<() => void>();

  async findAll(): Promise<Map<QuestionId, EasyExplanation>> {
    return new Map(this.explanations);
  }

  async saveAll(explanations: readonly EasyExplanation[]): Promise<void> {
    for (const explanation of explanations) this.explanations.set(explanation.questionId, explanation);
    this.emit();
  }

  async deleteAll(): Promise<void> {
    this.explanations.clear();
    this.emit();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
