import { describe, expect, it } from 'vitest';
import { ElapsedTimer } from './elapsedTimer';

describe('ElapsedTimer', () => {
  it('表示している間だけ数える（裏に回った時間は除く）', () => {
    const timer = new ElapsedTimer(1000);
    expect(timer.elapsed(4000)).toBe(3000);
    timer.pause(5000);
    expect(timer.elapsed(60_000)).toBe(4000);
    timer.resume(60_000);
    expect(timer.elapsed(62_000)).toBe(6000);
  });

  it('二重に止める・動かしても数え直さない。裏で始まったら表に戻ってから数える', () => {
    const timer = new ElapsedTimer(0);
    timer.pause(1000);
    timer.pause(2000);
    timer.resume(3000);
    timer.resume(4000);
    expect(timer.elapsed(5000)).toBe(3000);
    const hidden = new ElapsedTimer(0, false);
    expect(hidden.elapsed(10_000)).toBe(0);
    hidden.resume(10_000);
    expect(hidden.elapsed(12_000)).toBe(2000);
  });
});
