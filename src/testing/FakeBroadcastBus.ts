import type { BroadcastChannelLike } from '../infrastructure/indexeddb/changeChannel';

/** テスト用: 同じ名前のチャンネルどうしで、自分以外に届ける BroadcastChannel の偽物（届けるのはその場で） */
export class FakeBroadcastBus {
  private readonly channels = new Set<{ name: string; channel: BroadcastChannelLike }>();
  readonly names: string[] = [];

  readonly create = (name: string): BroadcastChannelLike => {
    this.names.push(name);
    const entry = {
      name,
      channel: {
        onmessage: null,
        postMessage: (message: unknown) => {
          for (const other of this.channels) {
            if (other !== entry && other.name === name) other.channel.onmessage?.({ data: structuredClone(message) });
          }
        },
        close: () => {
          this.channels.delete(entry);
        },
      } as BroadcastChannelLike,
    };
    this.channels.add(entry);
    return entry.channel;
  };
}
