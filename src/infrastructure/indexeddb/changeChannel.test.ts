import { describe, expect, it, vi } from 'vitest';
import { FakeBroadcastBus } from '../../testing/FakeBroadcastBus';
import { BroadcastChangeChannel, type BroadcastChannelLike } from './changeChannel';

describe('BroadcastChangeChannel', () => {
  it('g-kentei-study:changes で、ほかのタブ（別のチャンネル）に変わった種類だけを知らせる', () => {
    const bus = new FakeBroadcastBus();
    const tabA = new BroadcastChangeChannel(bus.create);
    const tabB = new BroadcastChangeChannel(bus.create);
    const onA = vi.fn();
    const onB = vi.fn();
    tabA.subscribe(onA);
    tabB.subscribe(onB);
    tabA.post('questions');
    expect(onB).toHaveBeenCalledWith('questions');
    expect(onA).not.toHaveBeenCalled();
    expect(bus.names.every((n) => n === 'g-kentei-study:changes')).toBe(true);
  });

  it('知らない形の通知は無視し、購読をやめたら知らせない', () => {
    const bus = new FakeBroadcastBus();
    const other = bus.create('g-kentei-study:changes');
    const channel = new BroadcastChangeChannel(bus.create);
    const listener = vi.fn();
    const unsubscribe = channel.subscribe(listener);
    for (const data of [null, 'questions', { topic: 'unknown' }, { topic: 42 }]) other.postMessage(data);
    expect(listener).not.toHaveBeenCalled();
    other.postMessage({ topic: 'learning' });
    expect(listener).toHaveBeenCalledWith('learning');
    unsubscribe();
    other.postMessage({ topic: 'sessions' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('BroadcastChannel が無い・送れないときは何もしない（保存は止めない）', () => {
    const none = new BroadcastChangeChannel(undefined);
    expect(() => none.post('questions')).not.toThrow();
    expect(() => none.subscribe(() => undefined)()).not.toThrow();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const broken = new BroadcastChangeChannel(
      () => ({ onmessage: null, close: () => undefined, postMessage: () => { throw new Error('closed'); } }) as BroadcastChannelLike,
    );
    expect(() => broken.post('questions')).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
