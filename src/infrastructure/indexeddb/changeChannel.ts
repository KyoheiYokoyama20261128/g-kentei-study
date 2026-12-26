import { storageKeys } from '../storageKeys';

/**
 * 別のタブ・ウィンドウへの変更の通知（BroadcastChannel `g-kentei-study:changes`。design.md 3.1）。
 * 送るのは「どの種類の記録が変わったか」だけ（教材の文・問題 ID は送らない）。使えないブラウザでは何もしない
 */
export const CHANGE_TOPICS = ['questions', 'learning', 'sessions', 'explanations'] as const;
export type ChangeTopic = (typeof CHANGE_TOPICS)[number];

export interface ChangeChannel {
  post(topic: ChangeTopic): void;
  subscribe(listener: (topic: ChangeTopic) => void): () => void;
}

/** BroadcastChannel のうち使うところ（テストでは偽物を渡す） */
export interface BroadcastChannelLike {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  close(): void;
}

const isTopic = (value: unknown): value is ChangeTopic => typeof value === 'string' && (CHANGE_TOPICS as readonly string[]).includes(value);

export class BroadcastChangeChannel implements ChangeChannel {
  private channel: BroadcastChannelLike | null = null;
  private readonly listeners = new Set<(topic: ChangeTopic) => void>();

  /** create が無い（BroadcastChannel が使えない）ときは何もしない */
  constructor(
    private readonly create: ((name: string) => BroadcastChannelLike) | undefined,
    /** 資格ごとに分ける（storageKeys の名前。PR 35） */
    private readonly name: string = storageKeys.changeChannel,
  ) {}

  post(topic: ChangeTopic): void {
    try {
      this.open()?.postMessage({ topic });
    } catch (e) {
      // 通知は補助（同じタブの画面は自分で更新する）。送れなくても保存は止めない
      console.warn('ほかのタブへの変更の通知に失敗しました', e);
    }
  }

  subscribe(listener: (topic: ChangeTopic) => void): () => void {
    this.open();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private open(): BroadcastChannelLike | null {
    if (this.channel !== null || this.create === undefined) return this.channel;
    this.channel = this.create(this.name);
    this.channel.onmessage = (event) => {
      const topic = (event.data as { topic?: unknown } | null)?.topic;
      if (!isTopic(topic)) return;
      for (const listener of [...this.listeners]) listener(topic);
    };
    return this.channel;
  }
}

/** ブラウザの BroadcastChannel（無ければ undefined） */
export function browserBroadcastChannel(): ((name: string) => BroadcastChannelLike) | undefined {
  return typeof BroadcastChannel === 'undefined' ? undefined : (name) => new BroadcastChannel(name) as unknown as BroadcastChannelLike;
}
