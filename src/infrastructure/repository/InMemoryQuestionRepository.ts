import type { ImportedPack } from '../../domain/question/ImportedPack';
import type { Question } from '../../domain/question/Question';
import { QuestionId } from '../../domain/question/QuestionId';
import type { QuestionRepository, SkippedQuestionsReport } from '../../domain/question/QuestionRepository';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import type { Textbook } from '../../domain/question/Textbook';
import { assertNoPackConflict, assertPackQuestions, assertTextbookQuestions, sortPacks, sortQuestions, sortTextbooks } from './questionOrder';

/** メモリに持つ QuestionRepository（テスト・開発用。design.md 3.1） */
export class InMemoryQuestionRepository implements QuestionRepository {
  private readonly questions = new Map<QuestionId, Question>();
  private readonly textbooks = new Map<SubjectCode, Textbook>();
  private readonly packs = new Map<string, ImportedPack>();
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
    for (const [id, question] of this.questions) if (question.subject === subject && question.source === 'textbook') this.questions.delete(id);
    this.textbooks.delete(subject);
    this.emit();
  }

  async listPacks(): Promise<ImportedPack[]> {
    return sortPacks([...this.packs.values()]);
  }

  async savePack(pack: ImportedPack, questions: readonly Question[]): Promise<void> {
    assertPackQuestions(pack, questions);
    assertNoPackConflict(pack, [...this.packs.values()]);
    this.removePackQuestions(pack.code);
    for (const question of questions) this.questions.set(question.id, question);
    this.packs.set(pack.packId, pack);
    this.emit();
  }

  async deletePack(packId: string): Promise<void> {
    const pack = this.packs.get(packId);
    if (pack === undefined) return;
    this.removePackQuestions(pack.code);
    this.packs.delete(packId);
    this.emit();
  }

  private removePackQuestions(code: string): void {
    for (const id of this.questions.keys()) if (QuestionId.isAdded(id) && QuestionId.codeOf(id) === code) this.questions.delete(id);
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
