import { describe, expect, it } from 'vitest';
import { SeededRandom, SequenceRandom } from '../../testing/SeededRandom';
import { shuffle } from './Random';

describe('shuffle', () => {
  it('元の配列は変えず、同じ要素を並べ替えた新しい配列を返す', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const result = shuffle(items, new SeededRandom(42));
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...result].sort((a, b) => a - b)).toEqual(items);
    expect(result).not.toEqual(items);
  });

  it('同じ種なら同じ並び', () => {
    expect(shuffle([1, 2, 3, 4, 5], new SeededRandom(7))).toEqual(shuffle([1, 2, 3, 4, 5], new SeededRandom(7)));
  });

  it('乱数が 0 ばかりなら Fisher–Yates の決まった並びになる（乱数が 1 に近くても範囲を出ない）', () => {
    expect(shuffle(['a', 'b', 'c', 'd'], new SequenceRandom([0]))).toEqual(['b', 'c', 'd', 'a']);
    expect(shuffle(['a', 'b', 'c', 'd'], new SequenceRandom([0.9999999]))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('空・1つの配列はそのまま', () => {
    expect(shuffle([], new SeededRandom())).toEqual([]);
    expect(shuffle(['x'], new SeededRandom())).toEqual(['x']);
  });
});
