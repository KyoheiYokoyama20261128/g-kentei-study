import { compareAnswers, type Answer } from '../../domain/learning/Answer';
import { withoutRetracted, type AnswerMark } from '../../domain/learning/AnswerMark';
import type { Bookmark } from '../../domain/learning/Bookmark';
import type { LearningRecordData, LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import type { QuestionId } from '../../domain/question/QuestionId';

/** メモリに持つ LearningRecordRepository（テスト・開発用。design.md 3.1） */
export class InMemoryLearningRecordRepository implements LearningRecordRepository {
  private readonly answers = new Map<string, Answer>();
  private readonly bookmarks = new Map<string, Bookmark>();
  private readonly marks = new Map<string, AnswerMark>();
  private readonly listeners = new Set<() => void>();

  async addAnswer(answer: Answer): Promise<void> {
    this.answers.set(answer.id, answer);
    for (const listener of [...this.listeners]) listener();
  }

  async addAnswers(answers: readonly Answer[]): Promise<void> {
    if (answers.length === 0) return;
    for (const answer of answers) this.answers.set(answer.id, answer);
    for (const listener of [...this.listeners]) listener();
  }

  async findAnswers(): Promise<Answer[]> {
    return withoutRetracted([...this.answers.values()], [...this.marks.values()]).sort(compareAnswers);
  }

  async findAnswersOf(id: QuestionId): Promise<Answer[]> {
    return (await this.findAnswers()).filter((a) => a.questionId === id);
  }

  async findBookmarks(): Promise<Bookmark[]> {
    return [...this.bookmarks.values()].sort((a, b) => (a.questionId < b.questionId ? -1 : a.questionId > b.questionId ? 1 : 0));
  }

  async saveBookmark(bookmark: Bookmark): Promise<void> {
    this.bookmarks.set(bookmark.questionId, bookmark);
    for (const listener of [...this.listeners]) listener();
  }

  async findAnswerMarks(): Promise<AnswerMark[]> {
    return [...this.marks.values()];
  }

  async saveAnswerMark(mark: AnswerMark): Promise<void> {
    this.marks.set(mark.answerId, mark);
    for (const listener of [...this.listeners]) listener();
  }

  async replaceAll(data: LearningRecordData): Promise<void> {
    this.answers.clear();
    this.bookmarks.clear();
    this.marks.clear();
    for (const answer of data.answers) this.answers.set(answer.id, answer);
    for (const bookmark of data.bookmarks) this.bookmarks.set(bookmark.questionId, bookmark);
    for (const mark of data.answerMarks) this.marks.set(mark.answerId, mark);
    for (const listener of [...this.listeners]) listener();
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
