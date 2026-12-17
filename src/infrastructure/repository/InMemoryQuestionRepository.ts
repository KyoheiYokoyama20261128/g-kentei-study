import type { Question } from '../../domain/question/Question';
import type { QuestionId } from '../../domain/question/QuestionId';
import type { QuestionRepository, SkippedQuestionsReport } from '../../domain/question/QuestionRepository';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import type { Textbook } from '../../domain/question/Textbook';
import { assertTextbookQuestions, sortQuestions, sortTextbooks } from './questionOrder';

/** メモリに持つ QuestionRepository（テスト・開発用。design.md 3.1） */
export class InMemoryQuestionRepository implements QuestionRepository {
  private readonly questions = new Map<QuestionId, Question>();
  private readonly textbooks = new Map<SubjectCode, Textbook>();
  private readonly listeners = new Set<() => void>();

  async findAll(): Promise<Question[]> {
    return sortQuestions([...this.questions.values()]);
  }

  async findById(id: QuestionId): Promise<Question | null> {
    return this.questions.get(id) ?? null;
  }

  async findByIds(ids: readonly QuestionId[]): Promise<Map<QuestionId, Question>> {
    const found = new Map<QuestionId, Question>();
    for (const id of ids) {
      const question = this.questions.get(id);
      if (question !== undefined) found.set(id, question);
    }
    return found;
  }

  async listTextbooks(): Promise<Textbook[]> {
    return sortTextbooks([...this.textbooks.values()]);
  }

  async saveTextbook(textbook: Textbook, questions: readonly Question[]): Promise<void> {
    assertTextbookQuestions(textbook, questions);
    for (const question of questions) this.questions.set(question.id, question);
    this.textbooks.set(textbook.subject, textbook);
    this.emit();
  }

  async deleteTextbook(subject: SubjectCode): Promise<void> {
    for (const [id, question] of this.questions) if (question.subject === subject) this.questions.delete(id);
    this.textbooks.delete(subject);
    this.emit();
  }

  async takeSkippedReport(): Promise<SkippedQuestionsReport | null> {
    return null;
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
