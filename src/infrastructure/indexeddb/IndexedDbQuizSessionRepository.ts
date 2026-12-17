import type { QuizSession } from '../../domain/quiz/QuizSession';
import type { QuizSessionRepository } from '../../domain/quiz/QuizSessionRepository';
import { latestActive, sessionsToPrune } from '../repository/sessionOrder';
import { isRecord } from '../serialization/fieldReaders';
import { PRACTICE_KIND, sessionFromRecord, sessionToRecord } from '../serialization/QuizSessionMapper';
import type { ChangeChannel } from './changeChannel';
import { STORES } from './database';
import { requestResult, type Database } from './idb';
import { recordLabel } from './recordLabel';

export interface IndexedDbQuizSessionRepositoryOptions {
  /** 別のタブへの変更の通知（省略時は知らせない） */
  readonly channel?: ChangeChannel;
  readonly logger?: Pick<Console, 'warn'>;
}

/**
 * IndexedDB の sessions ストアに保存する（design.md 3.1〜3.3）。演習（kind: 'practice'）だけを扱う（模試は IndexedDbMockExamRepository）。
 * 件数が少ない（途中の1つと終わった数十件）のでメモリには持たない。壊れたレコードは読み飛ばして console.warn（ID だけ・1件につき1回）し、
 * takeSkippedCount で報告する（同じレコードは1回だけ数える）
 */
export class IndexedDbQuizSessionRepository implements QuizSessionRepository {
  private readonly listeners = new Set<() => void>();
  private unsubscribeChannel: (() => void) | null = null;
  private readonly warned = new Set<string>();
  private pendingSkipped = 0;
  private readonly channel: ChangeChannel | undefined;
  private readonly logger: Pick<Console, 'warn'>;

  constructor(
    private readonly db: Database,
    options: IndexedDbQuizSessionRepositoryOptions = {},
  ) {
    this.channel = options.channel;
    this.logger = options.logger ?? console;
  }

  async findActive(): Promise<QuizSession | null> {
    const records = await this.db.run([STORES.sessions], 'readonly', (tx) =>
      requestResult(tx.objectStore(STORES.sessions).index('kind').getAll(PRACTICE_KIND)),
    );
    return latestActive(this.parse(records));
  }

  async findById(id: string): Promise<QuizSession | null> {
    const raw: unknown = await this.db.run([STORES.sessions], 'readonly', (tx) => requestResult(tx.objectStore(STORES.sessions).get(id)));
    // 模試のレコード（kind: 'mock'）は演習ではないので、無いものとする（壊れたとは数えない）
    if (raw === undefined || (isRecord(raw) && raw.kind !== PRACTICE_KIND)) return null;
    return this.parse([raw])[0] ?? null;
  }

  async save(session: QuizSession): Promise<void> {
    await this.db.run([STORES.sessions], 'readwrite', async (tx) => {
      tx.objectStore(STORES.sessions).put(sessionToRecord(session));
    });
    this.changed();
  }

  async prune(keep: number): Promise<void> {
    await this.db.run([STORES.sessions], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORES.sessions);
      const records = await requestResult(store.index('kind').getAll(PRACTICE_KIND));
      for (const id of sessionsToPrune(this.parse(records), keep)) store.delete(id);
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
        if (topic === 'sessions') this.emit();
      }) ?? null;
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      this.unsubscribeChannel?.();
      this.unsubscribeChannel = null;
    };
  }

  private parse(records: readonly unknown[]): QuizSession[] {
    const sessions: QuizSession[] = [];
    for (const raw of records) {
      try {
        sessions.push(sessionFromRecord(raw));
      } catch (e) {
        const label = recordLabel(raw);
        if (this.warned.has(label)) continue;
        this.warned.add(label);
        this.pendingSkipped++;
        this.logger.warn(`演習のレコードを読み飛ばしました: ${label}`, e instanceof Error ? e.message : '');
      }
    }
    return sessions;
  }

  private changed(): void {
    this.emit();
    this.channel?.post('sessions');
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
