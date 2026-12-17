import type { MockExam } from '../../domain/exam/MockExam';
import type { MockExamRepository } from '../../domain/exam/MockExamRepository';
import { finishedNewestFirst, latestActive } from './sessionOrder';

/** メモリに持つ MockExamRepository（テスト・開発用。design.md 3.1） */
export class InMemoryMockExamRepository implements MockExamRepository {
  private readonly exams = new Map<string, MockExam>();
  private readonly listeners = new Set<() => void>();

  async findActive(): Promise<MockExam | null> {
    return latestActive([...this.exams.values()]);
  }

  async findById(id: string): Promise<MockExam | null> {
    return this.exams.get(id) ?? null;
  }

  async findFinished(): Promise<MockExam[]> {
    return finishedNewestFirst([...this.exams.values()]);
  }

  async save(exam: MockExam): Promise<void> {
    this.exams.set(exam.id, exam);
    this.emit();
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

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
