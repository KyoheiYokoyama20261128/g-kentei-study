import { compareAnswers, type Answer } from '../../domain/learning/Answer';
import { withoutRetracted, type AnswerMark } from '../../domain/learning/AnswerMark';
import type { Bookmark } from '../../domain/learning/Bookmark';
import type { LearningRecordData, LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import { QuestionId } from '../../domain/question/QuestionId';
import { answerFromRecord, answerToRecord } from '../serialization/AnswerMapper';
import { answerMarkFromRecord, answerMarkToRecord } from '../serialization/AnswerMarkMapper';
import { bookmarkFromRecord, bookmarkToRecord } from '../serialization/BookmarkMapper';
import type { ChangeChannel } from './changeChannel';
import { STORES } from './database';
import { requestResult, type Database } from './idb';
import { recordLabel } from './recordLabel';

export interface IndexedDbLearningRecordRepositoryOptions {
  /** 別のタブへの変更の通知（省略時は知らせない） */
  readonly channel?: ChangeChannel;
  readonly logger?: Pick<Console, 'warn'>;
}

interface Loaded {
  readonly answers: Answer[];
  readonly bookmarks: Bookmark[];
  readonly marks: AnswerMark[];
}

/** ブックマーク・印のレコードのログに出す名前（問題 ID の形なら ID、それ以外は出さない） */
function questionIdLabel(raw: unknown): string {
  const id = typeof raw === 'object' && raw !== null ? (raw as { questionId?: unknown }).questionId : undefined;
  return typeof id === 'string' && QuestionId.isValid(id) ? id : '（ID 不明）';
}

/**
 * IndexedDB の answers・bookmarks・answerMarks ストアに保存する（design.md 3.1〜3.3）。回答は数千件の想定なので、一度読んだらメモリに持ち、
 * 保存したとき・別のタブの変更の通知で読み直す。壊れたレコードは読み飛ばして console.warn（ID だけ）し、takeSkippedCount で1回だけ報告する
 */
export class IndexedDbLearningRecordRepository implements LearningRecordRepository {
  private cache: Promise<Loaded> | null = null;
  private readonly listeners = new Set<() => void>();
  private unsubscribeChannel: (() => void) | null = null;
  private pendingSkipped = 0;
  /** 報告は1回の起動（インスタンス）につき1回まで（読み直すたびに繰り返さない） */
  private reported = false;
  private readonly channel: ChangeChannel | undefined;
  private readonly logger: Pick<Console, 'warn'>;

  constructor(
    private readonly db: Database,
    options: IndexedDbLearningRecordRepositoryOptions = {},
  ) {
    this.channel = options.channel;
    this.logger = options.logger ?? console;
  }

  async addAnswer(answer: Answer): Promise<void> {
    await this.db.run([STORES.answers], 'readwrite', async (tx) => {
      tx.objectStore(STORES.answers).put(answerToRecord(answer));
    });
    this.changed();
  }

  async addAnswers(answers: readonly Answer[]): Promise<void> {
    if (answers.length === 0) return;
    await this.db.run([STORES.answers], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORES.answers);
      for (const answer of answers) store.put(answerToRecord(answer));
    });
    this.changed();
  }

  async findAnswers(): Promise<Answer[]> {
    return [...(await this.loaded()).answers];
  }

  async findAnswersOf(id: QuestionId): Promise<Answer[]> {
    return (await this.findAnswers()).filter((a) => a.questionId === id);
  }

  async findBookmarks(): Promise<Bookmark[]> {
    return [...(await this.loaded()).bookmarks];
  }

  async saveBookmark(bookmark: Bookmark): Promise<void> {
    await this.db.run([STORES.bookmarks], 'readwrite', async (tx) => {
      tx.objectStore(STORES.bookmarks).put(bookmarkToRecord(bookmark));
    });
    this.changed();
  }

  async findAnswerMarks(): Promise<AnswerMark[]> {
    return [...(await this.loaded()).marks];
  }

  async saveAnswerMark(mark: AnswerMark): Promise<void> {
    await this.db.run([STORES.answerMarks], 'readwrite', async (tx) => {
      tx.objectStore(STORES.answerMarks).put(answerMarkToRecord(mark));
    });
    this.changed();
  }

  async replaceAll(data: LearningRecordData): Promise<void> {
    // 記録を作り直してから1つのトランザクションで消して入れる（途中で失敗したら中止され、元のまま）
    const answers = data.answers.map(answerToRecord);
    const bookmarks = data.bookmarks.map(bookmarkToRecord);
    const marks = data.answerMarks.map(answerMarkToRecord);
    await this.db.run([STORES.answers, STORES.bookmarks, STORES.answerMarks], 'readwrite', async (tx) => {
      const answerStore = tx.objectStore(STORES.answers);
      const bookmarkStore = tx.objectStore(STORES.bookmarks);
      const markStore = tx.objectStore(STORES.answerMarks);
      // 消すのはこのアプリの DB の自分のストアだけ（design.md 3.6）
      answerStore.clear();
      bookmarkStore.clear();
      markStore.clear();
      for (const record of answers) answerStore.put(record);
      for (const record of bookmarks) bookmarkStore.put(record);
      for (const record of marks) markStore.put(record);
    });
    this.changed();
  }

  async takeSkippedCount(): Promise<number> {
    const count = this.pendingSkipped;
    this.pendingSkipped = 0;
    return count;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    this.unsubscribeChannel ??=
      this.channel?.subscribe((topic) => {
        if (topic !== 'learning') return;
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

  private loaded(): Promise<Loaded> {
    this.db.ensureUsable();
    this.cache ??= this.load().catch((e: unknown) => {
      this.cache = null;
      throw e;
    });
    return this.cache;
  }

  private async load(): Promise<Loaded> {
    const [answerRecords, bookmarkRecords, markRecords] = await this.db.run([STORES.answers, STORES.bookmarks, STORES.answerMarks], 'readonly', (tx) =>
      Promise.all([
        requestResult(tx.objectStore(STORES.answers).getAll()),
        requestResult(tx.objectStore(STORES.bookmarks).getAll()),
        requestResult(tx.objectStore(STORES.answerMarks).getAll()),
      ]),
    );
    let skipped = 0;
    const answers: Answer[] = [];
    for (const raw of answerRecords) {
      try {
        answers.push(answerFromRecord(raw));
      } catch (e) {
        skipped++;
        this.logger.warn(`回答のレコードを読み飛ばしました: ${recordLabel(raw)}`, e instanceof Error ? e.message : '');
      }
    }
    const bookmarks: Bookmark[] = [];
    for (const raw of bookmarkRecords) {
      try {
        bookmarks.push(bookmarkFromRecord(raw));
      } catch (e) {
        skipped++;
        this.logger.warn(`ブックマークのレコードを読み飛ばしました: ${questionIdLabel(raw)}`, e instanceof Error ? e.message : '');
      }
    }
    const marks: AnswerMark[] = [];
    for (const raw of markRecords) {
      try {
        marks.push(answerMarkFromRecord(raw));
      } catch (e) {
        skipped++;
        this.logger.warn(`自信なしの印のレコードを読み飛ばしました: ${questionIdLabel(raw)}`, e instanceof Error ? e.message : '');
      }
    }
    if (skipped > 0 && !this.reported) {
      this.reported = true;
      this.pendingSkipped = skipped;
    }
    // ブックマークのストアのキーは問題 ID なので、読んだ順が問題 ID の順
    return { answers: withoutRetracted(answers, marks).sort(compareAnswers), bookmarks, marks };
  }

  private changed(): void {
    this.cache = null;
    this.emit();
    this.channel?.post('learning');
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
