import type { TextFragment } from '../../domain/textbook/PageText';

/** PDF の変換行列 [a, b, c, d, e, f] */
export type Matrix = readonly [number, number, number, number, number, number];

/** m1 × m2（pdf.js の Util.transform と同じ。m2 の座標を m1 で変換する） */
export function multiply(m1: Matrix, m2: Matrix): Matrix {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

/** pdf.js の getTextContent の1つの断片（使う欄だけ） */
export interface RawTextItem {
  readonly str: string;
  /** 文字の空間 → PDF の空間の行列（フォントの大きさ込み） */
  readonly transform: readonly number[];
  /** PDF の空間での幅・高さ（pt） */
  readonly width: number;
  readonly height: number;
}

function asMatrix(values: readonly number[]): Matrix | null {
  if (values.length < 6 || values.slice(0, 6).some((v) => !Number.isFinite(v))) return null;
  return [values[0]!, values[1]!, values[2]!, values[3]!, values[4]!, values[5]!];
}

/**
 * pdf.js の断片を、ページの左上が原点・y が下向き・単位 pt の断片にする（design.md 4.2）。
 * viewportTransform は page.getViewport({ scale: 1 }).transform（ページの回転・原点のずれを含む）。
 * x・y は文字の基準線の左端。空白だけの断片・座標が読めない断片は null
 */
export function toFragment(item: RawTextItem, viewportTransform: readonly number[]): TextFragment | null {
  if (item.str.trim() === '') return null;
  const text = asMatrix(item.transform);
  const viewport = asMatrix(viewportTransform);
  if (text === null || viewport === null) return null;
  const [, , c, d, x, y] = multiply(viewport, text);
  // 文字の高さ = 文字の空間の上向きの長さ（回転しても変わらない）。取れなければ pdf.js の height
  const height = Math.hypot(c, d) || item.height;
  return { text: item.str, x, y, width: item.width, height };
}
