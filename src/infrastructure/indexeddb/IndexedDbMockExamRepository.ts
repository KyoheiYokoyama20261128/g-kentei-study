import type { MockExam } from '../../domain/exam/MockExam';
import type { MockExamRepository } from '../../domain/exam/MockExamRepository';
import { finishedNewestFirst, latestActive } from '../repository/sessionOrder';
import { isRecord } from '../serialization/fieldReaders';
import { MOCK_KIND, mockExamFromRecord, mockExamToRecord } from '../serialization/MockExamMapper';
import type { ChangeChannel } from './changeChannel';
import { STORES } from './database';
import { requestResult, type Database } from './idb';
import { recordLabel } from './recordLabel';

export interface IndexedDbMockExamRepositoryOptions {
  /** 別のタブへの変更の通知（省略時は知らせない） */
  readonly channel?: ChangeChannel;
  readonly logger?: Pick<Console, 'warn'>;
}

/**
 * IndexedDB の sessions ストアに、kind: 'mock' で保存する（design.md 3.1〜3.3）。演習（kind: 'practice'）には触らない。
 * 件数が少ない（途中の1つと終わった数十件）のでメモリには持たない。壊れたレコードは読み飛ばして console.warn（ID だけ・1件につき1回）し、
 * takeSkippedCount で報告する（同じレコードは1回だけ数える）
 */
export class IndexedDbMockExamRepository implements MockExamRepository {
  private readonly listeners = new Set<() => void>();
  private unsubscribeChannel: (() => void) | null = null;
  private readonly warned = new Set<string>();
  private pendingSkipped = 0;
  private readonly channel: ChangeChannel | undefined;
  private readonly logger: Pick<Console, 'warn'>;

  constructor(
    private readonly db: Database,
    options: IndexedDbMockExamRepositoryOptions = {},
  ) {
    this.channel = options.channel;
    this.logger = options.logger ?? console;
  }

  async findActive(): Promise<MockExam | null> {
    return latestActive(await this.all());
  }

  async findById(id: string): Promise<MockExam | null> {
    const raw: unknown = await this.db.run([STORES.sessions], 'readonly', (tx) => requestResult(tx.objectStore(STORES.sessions).get(id)));
    // 演習のレコード（kind: 'practice'）は模試ではないので、無いものとする（壊れたとは数えない）
    if (raw === undefined || (isRecord(raw) && raw.kind !== MOCK_KIND)) return null;
    return this.parse([raw])[0] ?? null;
  }

  async findFinished(): Promise<MockExam[]> {
    return finishedNewestFirst(await this.all());
  }

  async save(exam: MockExam): Promise<void> {
    await this.db.run([STORES.sessions], 'readwrite', async (tx) => {
      tx.objectStore(STORES.sessions).put(mockExamToRecord(exam));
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

  private async all(): Promise<MockExam[]> {
    const records = await this.db.run([STORES.sessions], 'readonly', (tx) =>
      requestResult(tx.objectStore(STORES.sessions).index('kind').getAll(MOCK_KIND)),
    );
    return this.parse(records);
  }

  private parse(records: readonly unknown[]): MockExam[] {
    const exams: MockExam[] = [];
    for (const raw of records) {
      try {
        exams.push(mockExamFromRecord(raw));
      } catch (e) {
        const label = recordLabel(raw);
        if (this.warned.has(label)) continue;
        this.warned.add(label);
        this.pendingSkipped++;
        this.logger.warn(`模試のレコードを読み飛ばしました: ${label}`, e instanceof Error ? e.message : '');
      }
    }
    return exams;
  }

  private changed(): void {
    this.emit();
    this.channel?.post('sessions');
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
