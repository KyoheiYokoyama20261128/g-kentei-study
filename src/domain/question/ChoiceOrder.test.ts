import { describe, expect, it } from 'vitest';
import { SeededRandom, SequenceRandom } from '../../testing/SeededRandom';
import { ValidationError } from '../shared/errors';
import { ChoiceOrder } from './ChoiceOrder';

describe('ChoiceOrder', () => {
  it('教材の順: 表示の記号は教材の記号と同じ', () => {
    const order = ChoiceOrder.identity();
    expect(order.keys).toEqual(['a', 'b', 'c', 'd']);
    expect(order.labelOf('c')).toBe('ウ');
    expect(order.isIdentity()).toBe(true);
    expect(order.toString()).toBe('abcd');
  });

  it('並べ替えた順: 表示の位置に振り直した記号を付ける', () => {
    const order = ChoiceOrder.parse('cabd');
    expect(order.keyAt(0)).toBe('c');
    expect(order.labelOf('c')).toBe('ア');
    expect(order.labelOf('a')).toBe('イ');
    expect(order.labelOf('d')).toBe('エ');
    expect(order.isIdentity()).toBe(false);
  });

  it('乱数で並べ替える（同じ種なら同じ順・4つの記号が1回ずつ）', () => {
    const order = ChoiceOrder.shuffled(new SeededRandom(3));
    expect([...order.keys].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(ChoiceOrder.shuffled(new SeededRandom(3)).toString()).toBe(order.toString());
    expect(ChoiceOrder.shuffled(new SequenceRandom([0])).toString()).toBe('bcda');
  });

  it('保存形式と行き来できる', () => {
    const order = ChoiceOrder.shuffled(new SeededRandom(9));
    expect(ChoiceOrder.parse(order.toString()).keys).toEqual(order.keys);
  });

  it.each(['abc', 'abcde', 'aabc', 'abce', ''])('形が違えば ValidationError（%s）', (text) => {
    expect(() => ChoiceOrder.parse(text)).toThrow(ValidationError);
  });

  it('位置が範囲の外なら ValidationError', () => {
    expect(() => ChoiceOrder.identity().keyAt(4)).toThrow(ValidationError);
  });
});
