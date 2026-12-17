import { describe, expect, it } from 'vitest';
import { multiply, toFragment, type RawTextItem } from './pdfCoordinates';

const item = (transform: number[], str = '0001', width = 22, height = 10): RawTextItem => ({ str, transform, width, height });

describe('multiply', () => {
  it('pdf.js の Util.transform と同じ順で掛ける（右の行列の座標を左の行列で変換する）', () => {
    expect(multiply([1, 0, 0, -1, 0, 595], [10, 0, 0, 10, 40, 525])).toEqual([10, 0, 0, -10, 40, 70]);
    expect(multiply([2, 0, 0, 2, 0, 0], [1, 0, 0, 1, 3, 4])).toEqual([2, 0, 0, 2, 6, 8]);
  });
});

describe('toFragment', () => {
  it('下が原点・y 上向きの PDF の座標を、左上が原点・y 下向きにする', () => {
    // A4 横（842 × 595）、回転なし: viewport.transform = [1, 0, 0, -1, 0, 595]
    expect(toFragment(item([10, 0, 0, 10, 40, 525]), [1, 0, 0, -1, 0, 595])).toEqual({ text: '0001', x: 40, y: 70, width: 22, height: 10 });
  });

  it('ページが回転していても（縦長の紙を90度回して横長に見せる）、表示の座標になる', () => {
    // 縦長の紙（595 × 842）を /Rotate 90: viewport.transform = [0, 1, 1, 0, 0, 0]。文字も紙の上で回してある
    expect(toFragment(item([0, 10, -10, 0, 70, 40]), [0, 1, 1, 0, 0, 0])).toEqual({ text: '0001', x: 40, y: 70, width: 22, height: 10 });
  });

  it('紙の原点がずれていても（MediaBox が 0 0 から始まらない）表示の座標になる', () => {
    // MediaBox [100 50 942 645]: viewport.transform = [1, 0, 0, -1, -100, 645]
    expect(toFragment(item([10, 0, 0, 10, 140, 575]), [1, 0, 0, -1, -100, 645])).toMatchObject({ x: 40, y: 70 });
  });

  it('文字の高さは行列から取り、取れなければ pdf.js の height を使う', () => {
    expect(toFragment(item([0, 0, 0, 0, 40, 525], '0001', 22, 9), [1, 0, 0, -1, 0, 595])).toMatchObject({ height: 9 });
    expect(toFragment(item([12, 0, 0, 12, 40, 525], '0001', 22, 0), [1, 0, 0, -1, 0, 595])).toMatchObject({ height: 12 });
  });

  it('空白だけの断片・行列が読めない断片は null', () => {
    expect(toFragment(item([10, 0, 0, 10, 40, 525], ' 　'), [1, 0, 0, -1, 0, 595])).toBeNull();
    expect(toFragment(item([10, 0, 0, 10, 40]), [1, 0, 0, -1, 0, 595])).toBeNull();
    expect(toFragment(item([10, 0, 0, 10, Number.NaN, 525]), [1, 0, 0, -1, 0, 595])).toBeNull();
  });
});
