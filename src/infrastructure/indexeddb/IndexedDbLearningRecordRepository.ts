import { compareAnswers, type Answer } from '../../domain/learning/Answer';
import type { LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import type { QuestionId } from '../../domain/question/QuestionId';
import { answerFromRecord, answerToRecord } from '../serialization/AnswerMapper';
import type { ChangeChannel } from './changeChannel';
import { STORES } from './database';
import { requestResult, type Database } from './idb';
import { recordLabel } from './recordLabel';

export interface IndexedDbLearningRecordRepositoryOptions {
  /** 別のタブへの変更の通知（省略時は知らせない） */
  readonly channel?: ChangeChannel;
  readonly logger?: Pick<Console, 'warn'>;
}

/**
 * IndexedDB の answers ストアに保存する（design.md 3.1〜3.3）。回答は数千件の想定なので、一度読んだらメモリに持ち、
 * 足したとき・別のタブの変更の通知で読み直す。壊れたレコードは読み飛ばして console.warn（ID だけ）し、takeSkippedCount で1回だけ報告する
 */
export class IndexedDbLearningRecordRepository implements LearningRecordRepository {
  private cache: Promise<Answer[]> | null = null;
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
    this.cache = null;
    this.emit();
    this.channel?.post('learning');
  }

  async findAnswers(): Promise<Answer[]> {
    this.db.ensureUsable();
    this.cache ??= this.load().catch((e: unknown) => {
      this.cache = null;
      throw e;
    });
    return [...(await this.cache)];
  }

  async findAnswersOf(id: QuestionId): Promise<Answer[]> {
    return (await this.findAnswers()).filter((a) => a.questionId === id);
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

  private async load(): Promise<Answer[]> {
    const records = await this.db.run([STORES.answers], 'readonly', (tx) => requestResult(tx.objectStore(STORES.answers).getAll()));
    const answers: Answer[] = [];
    let skipped = 0;
    for (const raw of records) {
      try {
        answers.push(answerFromRecord(raw));
      } catch (e) {
        skipped++;
        this.logger.warn(`回答のレコードを読み飛ばしました: ${recordLabel(raw)}`, e instanceof Error ? e.message : '');
      }
    }
    if (skipped > 0 && !this.reported) {
      this.reported = true;
      this.pendingSkipped = skipped;
    }
    return answers.sort(compareAnswers);
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
