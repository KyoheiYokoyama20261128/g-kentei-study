import type { ImportedPack } from '../../domain/question/ImportedPack';
import type { Question } from '../../domain/question/Question';
import { QuestionId } from '../../domain/question/QuestionId';
import type { QuestionRepository, SkippedQuestionsReport } from '../../domain/question/QuestionRepository';
import { SUBJECT_CODES, type SubjectCode } from '../../domain/question/SubjectCode';
import type { Textbook } from '../../domain/question/Textbook';
import { assertNoPackConflict, assertPackQuestions, assertTextbookQuestions, sortPacks, sortQuestions, sortTextbooks } from '../repository/questionOrder';
import { isRecord } from '../serialization/fieldReaders';
import {
  packFromRecord,
  packToRecord,
  questionFromRecord,
  questionToRecord,
  textbookFromRecord,
  textbookToRecord,
} from '../serialization/QuestionMapper';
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

/** その記号の追加した問題の ID か */
function isPackQuestionKey(key: IDBValidKey, code: string): boolean {
  return typeof key === 'string' && QuestionId.isValid(key) && QuestionId.isAdded(key) && QuestionId.codeOf(key) === code;
}

/**
 * IndexedDB の questions・textbooks・questionPacks ストアに保存する（design.md 3.1〜3.3・4.8）。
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
      // 同じ科目の追加した問題は消さない（追加問題ファイルごとに消す）
      for (const key of keys) if (!(typeof key === 'string' && QuestionId.isValid(key) && QuestionId.isAdded(key))) store.delete(key);
      tx.objectStore(STORES.textbooks).delete(subject);
    });
    this.changed();
  }

  async listPacks(): Promise<ImportedPack[]> {
    return this.db.run([STORES.questionPacks], 'readonly', async (tx) => this.readPacks(tx));
  }

  async savePack(pack: ImportedPack, questions: readonly Question[]): Promise<void> {
    assertPackQuestions(pack, questions);
    await this.db.run([STORES.questions, STORES.questionPacks], 'readwrite', async (tx) => {
      // 記号の重なりは保存するトランザクションの中で確かめる（別のタブで同じ記号を保存した直後でも重ねない）
      assertNoPackConflict(pack, await this.readPacks(tx));
      const store = tx.objectStore(STORES.questions);
      // そのファイルの問題はすべて置き換える（ファイルから無くなった問題・今回保存しない問題は消す。design.md 4.8）
      const keys = await requestResult(store.getAllKeys());
      for (const key of keys) if (isPackQuestionKey(key, pack.code)) store.delete(key);
      for (const question of questions) store.put(questionToRecord(question, pack.importedAt));
      tx.objectStore(STORES.questionPacks).put(packToRecord(pack));
    });
    this.changed();
  }

  async deletePack(packId: string): Promise<void> {
    const deleted = await this.db.run([STORES.questions, STORES.questionPacks], 'readwrite', async (tx) => {
      const packs = tx.objectStore(STORES.questionPacks);
      const pack = (await this.readPacks(tx)).find((p) => p.packId === packId);
      if (pack === undefined) return false;
      const store = tx.objectStore(STORES.questions);
      const keys = await requestResult(store.getAllKeys());
      for (const key of keys) if (isPackQuestionKey(key, pack.code)) store.delete(key);
      packs.delete(pack.packId);
      return true;
    });
    if (deleted) this.changed();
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

  /** 取り込んだ追加問題ファイルの情報（壊れたレコードは読み飛ばす。ログに中身は出さない） */
  private async readPacks(tx: IDBTransaction): Promise<ImportedPack[]> {
    const records = await requestResult(tx.objectStore(STORES.questionPacks).getAll());
    const packs: ImportedPack[] = [];
    for (const raw of records) {
      try {
        packs.push(packFromRecord(raw));
      } catch (e) {
        this.logger.warn('取り込んだ追加問題ファイルの情報を読み飛ばしました', e instanceof Error ? e.message : '');
      }
    }
    return sortPacks(packs);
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
        // 科目が分かるのは教材の問題だけ（追加した問題の ID に科目は無い。ファイルを取り込み直す）
        const subject = label === '（ID 不明）' ? null : QuestionId.subjectOf(QuestionId.parse(label));
        if (subject !== null) skippedSubjects.add(subject);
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
