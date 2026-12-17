import { describe, expect, it } from 'vitest';
import { groupIntoLines, joinLines, joinTexts, typicalLineGap, type TextLine } from './lineLayout';
import type { TextFragment } from './PageText';

const frag = (text: string, x: number, y: number, width = text.length * 10, height = 10): TextFragment => ({ text, x, y, width, height });
const line = (text: string, y: number): TextLine => ({ text, y, height: 10, x: 0 });

describe('groupIntoLines', () => {
  it('y が近い断片を1行にまとめ、行は上から・行の中は左から並べる', () => {
    const lines = groupIntoLines([frag('二行目', 0, 40), frag('の後半', 30, 41), frag('一行目', 0, 20), frag('の後半', 30, 19)]);
    expect(lines.map((l) => l.text)).toEqual(['一行目の後半', '二行目の後半']);
    expect(lines[0]!.y).toBeCloseTo(19.5);
  });

  it('少し離れた断片の間には空白を1つ入れ、くっついた断片はそのままつなぐ', () => {
    expect(groupIntoLines([frag('gradient', 0, 10, 40), frag('descent', 45, 10, 35)])[0]!.text).toBe('gradient descent');
    expect(groupIntoLines([frag('みか', 0, 10, 20), frag('ん法', 20, 10, 20)])[0]!.text).toBe('みかん法');
    expect(groupIntoLines([frag('a ', 0, 10, 10), frag('b', 20, 10, 5)])[0]!.text).toBe('a b');
  });

  it('y の差が文字の高さの半分を超えれば別の行', () => {
    expect(groupIntoLines([frag('上', 0, 10), frag('下', 0, 16)]).map((l) => l.text)).toEqual(['上', '下']);
    expect(groupIntoLines([frag('同', 0, 10), frag('じ', 10, 15)]).map((l) => l.text)).toEqual(['同じ']);
  });

  it('空白だけの断片・座標が数でない断片は捨て、行の前後の空白を除く', () => {
    const lines = groupIntoLines([frag('  ', 0, 10), frag('　本文　', 0, 30), frag('x', Number.NaN, 50)]);
    expect(lines.map((l) => l.text)).toEqual(['本文']);
  });
});

describe('joinLines', () => {
  it('折り返しは空白なしでつなぎ、英数字どうしなら空白を1つ入れる', () => {
    expect(joinLines([line('架空のアルゴリ', 0), line('ズムである。', 16)], 16)).toBe('架空のアルゴリズムである。');
    expect(joinLines([line('This is a', 0), line('fictional text.', 16)], 16)).toBe('This is a fictional text.');
    expect(joinLines([line('(X^TX)', 0), line('^{-1}を求める', 16)], 16)).toBe('(X^TX)^{-1}を求める');
    expect(joinLines([line('出す。', 0), line('Then it ends.', 16)], 16)).toBe('出す。Then it ends.');
  });

  it('行の間が普段の 1.5 倍以上空いていれば段落として改行を残す', () => {
    expect(joinLines([line('一段落目。', 0), line('続き。', 16), line('二段落目。', 48)], 16)).toBe('一段落目。続き。\n二段落目。');
    expect(joinLines([line('一段落目。', 0), line('二段落目。', 48)], null)).toBe('一段落目。二段落目。');
  });

  it('行頭が「・」「①〜⑳」「(1)」なら改行を残す', () => {
    expect(joinLines([line('要点：', 0), line('・その1', 16), line('・その2', 32)], 16)).toBe('要点：\n・その1\n・その2');
    expect(joinLines([line('手順：', 0), line('①準備', 16), line('⑳最後', 32)], 16)).toBe('手順：\n①準備\n⑳最後');
    expect(joinLines([line('次の通り。', 0), line('(1) 架空', 16), line('（2）架空', 32)], 16)).toBe('次の通り。\n(1) 架空\n（2）架空');
  });

  it('joinTexts は片方が空ならもう片方', () => {
    expect(joinTexts('', 'あ')).toBe('あ');
    expect(joinTexts('A', '')).toBe('A');
  });
});

describe('typicalLineGap', () => {
  it('行の間の中央の値。行が2つ未満なら null', () => {
    expect(typicalLineGap([line('a', 0), line('b', 16), line('c', 32), line('d', 80)])).toBe(16);
    expect(typicalLineGap([line('a', 0)])).toBeNull();
  });
});
