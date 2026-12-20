import type { EasyExplanation } from '../../domain/question/EasyExplanation';
import type { EasyExplanationRepository } from '../../domain/question/EasyExplanationRepository';
import type { QuestionId } from '../../domain/question/QuestionId';
import { easyExplanationFromRecord, easyExplanationToRecord } from '../serialization/EasyExplanationMapper';
import type { ChangeChannel } from './changeChannel';
import { STORES } from './database';
import { requestResult, type Database } from './idb';

export interface IndexedDbEasyExplanationRepositoryOptions {
  readonly channel?: ChangeChannel;
  readonly logger?: Pick<Console, 'warn'>;
}

/**
 * IndexedDB の easyExplanations ストアに保存する（design.md 3.2・4.9）。一度読んだらメモリに持ち、保存・削除・
 * 別のタブの変更の通知で読み直す。壊れたレコードは読み飛ばして console.warn（項目の名前だけ。**中身は出さない**）
 */
export class IndexedDbEasyExplanationRepository implements EasyExplanationRepository {
  private cache: Promise<Map<QuestionId, EasyExplanation>> | null = null;
  private readonly listeners = new Set<() => void>();
  private unsubscribeChannel: (() => void) | null = null;
  private readonly channel: ChangeChannel | undefined;
  private readonly logger: Pick<Console, 'warn'>;

  constructor(
    private readonly db: Database,
    options: IndexedDbEasyExplanationRepositoryOptions = {},
  ) {
    this.channel = options.channel;
    this.logger = options.logger ?? console;
  }

  async findAll(): Promise<Map<QuestionId, EasyExplanation>> {
    this.db.ensureUsable();
    this.cache ??= this.load().catch((e: unknown) => {
      this.cache = null;
      throw e;
    });
    return new Map(await this.cache);
  }

  async saveAll(explanations: readonly EasyExplanation[]): Promise<void> {
    await this.db.run([STORES.easyExplanations], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORES.easyExplanations);
      for (const explanation of explanations) store.put(easyExplanationToRecord(explanation));
    });
    this.changed();
  }

  async deleteAll(): Promise<void> {
    await this.db.run([STORES.easyExplanations], 'readwrite', async (tx) => {
      // このアプリの自分のストアだけを空にする（ほかのストア・ほかのアプリの保存には触らない）
      tx.objectStore(STORES.easyExplanations).clear();
    });
    this.changed();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    this.unsubscribeChannel ??=
      this.channel?.subscribe((topic) => {
        if (topic !== 'explanations') return;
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

  private async load(): Promise<Map<QuestionId, EasyExplanation>> {
    const records = await this.db.run([STORES.easyExplanations], 'readonly', (tx) =>
      requestResult(tx.objectStore(STORES.easyExplanations).getAll()),
    );
    const found = new Map<QuestionId, EasyExplanation>();
    for (const raw of records) {
      try {
        const explanation = easyExplanationFromRecord(raw);
        found.set(explanation.questionId, explanation);
      } catch (e) {
        this.logger.warn('やさしい解説のレコードを読み飛ばしました', e instanceof Error ? e.message : '');
      }
    }
    return found;
  }

  private changed(): void {
    this.cache = null;
    this.emit();
    this.channel?.post('explanations');
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
