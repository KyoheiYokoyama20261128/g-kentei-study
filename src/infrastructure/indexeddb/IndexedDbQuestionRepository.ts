import type { Question } from '../../domain/question/Question';
import { QuestionId } from '../../domain/question/QuestionId';
import type { QuestionRepository, SkippedQuestionsReport } from '../../domain/question/QuestionRepository';
import { SUBJECT_CODES, type SubjectCode } from '../../domain/question/SubjectCode';
import type { Textbook } from '../../domain/question/Textbook';
import { assertTextbookQuestions, sortQuestions, sortTextbooks } from '../repository/questionOrder';
import { isRecord } from '../serialization/fieldReaders';
import { questionFromRecord, questionToRecord, textbookFromRecord, textbookToRecord } from '../serialization/QuestionMapper';
import type { ChangeChannel } from './changeChannel';
import { STORES } from './database';
import { requestResult, type Database } from './idb';

export interface IndexedDbQuestionRepositoryOptions {
  /** 別のタブへの変更の通知（省略時は知らせない） */
  readonly channel?: ChangeChannel;
  readonly logger?: Pick<Console, 'warn'>;
}

/** 壊れたレコードのログに出す名前（ID の形なら ID、それ以外は出さない。**中身は出さない**） */
function labelOf(raw: unknown): string {
  const id = isRecord(raw) ? raw.id : undefined;
  return typeof id === 'string' && QuestionId.isValid(id) ? id : '（ID 不明）';
}

/**
 * IndexedDB の questions・textbooks ストアに保存する（design.md 3.1〜3.3）。
 * 問題は一度読んだらメモリに持ち、保存・削除・別のタブの変更の通知で読み直す。
 * 壊れたレコードは読み飛ばして console.warn（ID だけ）し、takeSkippedReport で1回だけ報告する
 */
export class IndexedDbQuestionRepository implements QuestionRepository {
  private cache: Promise<Question[]> | null = null;
  private readonly listeners = new Set<() => void>();
  private unsubscribeChannel: (() => void) | null = null;
  private pendingReport: SkippedQuestionsReport | null = null;
  /** 報告は1回の起動（インスタンス）につき1回まで（読み直すたびに繰り返さない） */
  private reported = false;
  private readonly channel: ChangeChannel | undefined;
  private readonly logger: Pick<Console, 'warn'>;

  constructor(
    private readonly db: Database,
    options: IndexedDbQuestionRepositoryOptions = {},
  ) {
    this.channel = options.channel;
    this.logger = options.logger ?? console;
  }

  async findAll(): Promise<Question[]> {
    this.db.ensureUsable();
    this.cache ??= this.loadQuestions().catch((e: unknown) => {
      this.cache = null;
      throw e;
    });
    return [...(await this.cache)];
  }

  async findById(id: QuestionId): Promise<Question | null> {
    return (await this.findAll()).find((q) => q.id === id) ?? null;
  }

  async findByIds(ids: readonly QuestionId[]): Promise<Map<QuestionId, Question>> {
    const wanted = new Set(ids);
    return new Map((await this.findAll()).filter((q) => wanted.has(q.id)).map((q) => [q.id, q]));
  }

  async listTextbooks(): Promise<Textbook[]> {
    const records = await this.db.run([STORES.textbooks], 'readonly', (tx) => requestResult(tx.objectStore(STORES.textbooks).getAll()));
    const textbooks: Textbook[] = [];
    for (const raw of records) {
      try {
        textbooks.push(textbookFromRecord(raw));
      } catch (e) {
        this.logger.warn('取り込んだ冊の情報を読み飛ばしました', e);
      }
    }
    return sortTextbooks(textbooks);
  }

  async saveTextbook(textbook: Textbook, questions: readonly Question[]): Promise<void> {
    assertTextbookQuestions(textbook, questions);
    await this.db.run([STORES.questions, STORES.textbooks], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORES.questions);
      // 同じ ID は置き換え（put）、ほかの問題は残す（前に取り込んだ版の問題は、その版のまま残る。design.md 4.6）
      for (const question of questions) store.put(questionToRecord(question, textbook.importedAt));
      tx.objectStore(STORES.textbooks).put(textbookToRecord(textbook));
    });
    this.changed();
  }

  async deleteTextbook(subject: SubjectCode): Promise<void> {
    await this.db.run([STORES.questions, STORES.textbooks], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORES.questions);
      const keys = await requestResult(store.index('subject').getAllKeys(subject));
      for (const key of keys) store.delete(key);
      tx.objectStore(STORES.textbooks).delete(subject);
    });
    this.changed();
  }

  async takeSkippedReport(): Promise<SkippedQuestionsReport | null> {
    const report = this.pendingReport;
    this.pendingReport = null;
    return report;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    this.unsubscribeChannel ??=
      this.channel?.subscribe((topic) => {
        if (topic !== 'questions') return;
        this.cache = null;
        this.emit();
      }) ?? null;
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      this.unsubscribeChannel?.();
      this.unsubscribeChannel = null;
    };
  }

  private async loadQuestions(): Promise<Question[]> {
    const records = await this.db.run([STORES.questions], 'readonly', (tx) => requestResult(tx.objectStore(STORES.questions).getAll()));
    const questions: Question[] = [];
    const skippedSubjects = new Set<SubjectCode>();
    let skipped = 0;
    for (const raw of records) {
      try {
        questions.push(questionFromRecord(raw));
      } catch (e) {
        skipped++;
        const label = labelOf(raw);
        if (label !== '（ID 不明）') skippedSubjects.add(QuestionId.subjectOf(QuestionId.parse(label)));
        this.logger.warn(`問題のレコードを読み飛ばしました: ${label}`, e instanceof Error ? e.message : '');
      }
    }
    if (skipped > 0 && !this.reported) {
      this.reported = true;
      this.pendingReport = { count: skipped, subjects: SUBJECT_CODES.filter((s) => skippedSubjects.has(s)) };
    }
    return sortQuestions(questions);
  }

  private changed(): void {
    this.cache = null;
    this.emit();
    this.channel?.post('questions');
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
