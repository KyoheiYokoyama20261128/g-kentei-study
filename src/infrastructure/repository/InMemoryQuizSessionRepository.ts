import type { QuizSession } from '../../domain/quiz/QuizSession';
import type { QuizSessionRepository } from '../../domain/quiz/QuizSessionRepository';
import { latestActive, sessionsToPrune } from './sessionOrder';

/** メモリに持つ QuizSessionRepository（テスト・開発用。design.md 3.1） */
export class InMemoryQuizSessionRepository implements QuizSessionRepository {
  private readonly sessions = new Map<string, QuizSession>();
  private readonly listeners = new Set<() => void>();

  async findActive(): Promise<QuizSession | null> {
    return latestActive([...this.sessions.values()]);
  }

  async findById(id: string): Promise<QuizSession | null> {
    return this.sessions.get(id) ?? null;
  }

  async save(session: QuizSession): Promise<void> {
    this.sessions.set(session.id, session);
    this.emit();
  }

  async prune(keep: number): Promise<void> {
    for (const id of sessionsToPrune([...this.sessions.values()], keep)) this.sessions.delete(id);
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
