import type { TextFragment } from './PageText';
import { LIST_ITEM_START, PARAGRAPH_GAP_RATIO, SAME_LINE_RATIO, WORD_GAP_RATIO } from './textbookFormat';

/**
 * 断片をまとめた1行（design.md 4.3 の手順 7）。mochimono-check の textLayout.ts の考え方を、
 * y 下向きの座標・「y 付きの行」を返す形に直したもの（表のタブは使わない）
 */
export interface TextLine {
  /** 基準線の y（行の中の断片の平均） */
  readonly y: number;
  /** 行の中でいちばん高い断片の高さ */
  readonly height: number;
  /** 行の左端の x */
  readonly x: number;
  readonly text: string;
}

const FALLBACK_HEIGHT = 10;

function trimLine(text: string): string {
  return text.replace(/^[ \u3000]+|[ \u3000]+$/gu, '');
}

/**
 * 断片を、y の近さで行にまとめる。行は上から、行の中は左から並べ、少し離れた断片の間には空白を1つ入れる。
 * 空白だけの断片は捨てる
 */
export function groupIntoLines(fragments: readonly TextFragment[]): TextLine[] {
  const usable = fragments.filter((f) => f.text.trim() !== '' && Number.isFinite(f.x) && Number.isFinite(f.y));
  const sorted = [...usable].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: { y: number; height: number; items: TextFragment[] }[] = [];
  for (const fragment of sorted) {
    const h = fragment.height > 0 ? fragment.height : FALLBACK_HEIGHT;
    const row = rows.find((r) => Math.abs(r.y - fragment.y) <= Math.max(r.height, h) * SAME_LINE_RATIO);
    if (row === undefined) rows.push({ y: fragment.y, height: h, items: [fragment] });
    else {
      row.items.push(fragment);
      row.height = Math.max(row.height, h);
    }
  }
  return rows
    .map((row) => {
      const items = [...row.items].sort((a, b) => a.x - b.x);
      let text = '';
      let end: number | null = null;
      for (const item of items) {
        if (end !== null && item.x - end >= row.height * WORD_GAP_RATIO && !/[ \u3000]$/u.test(text) && !/^[ \u3000]/u.test(item.text)) {
          text += ' ';
        }
        text += item.text;
        end = Math.max(end ?? -Infinity, item.x + item.width);
      }
      const y = items.reduce((sum, item) => sum + item.y, 0) / items.length;
      return { y, height: row.height, x: items[0]?.x ?? 0, text: trimLine(text) };
    })
    .filter((line) => line.text !== '')
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

/** 行の間（基準線の差）の普段の大きさ。行が2つ未満なら null（段落の区切りを判断しない） */
export function typicalLineGap(lines: readonly TextLine[]): number | null {
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const gap = (lines[i] as TextLine).y - (lines[i - 1] as TextLine).y;
    if (gap > 0) gaps.push(gap);
  }
  if (gaps.length === 0) return null;
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor((gaps.length - 1) / 2)] as number;
}

// 英語の文が折り返されたところ（前の行の終わりと次の行の始まりが英数字など）は空白でつなぐ
const ASCII_END = /[A-Za-z0-9.,;:!?)\]]$/;
const ASCII_START = /^[A-Za-z0-9([]/;

/**
 * 2つの文をつなぐ（design.md 4.3 の手順 10）。折り返しは空白なしでつなぎ、英数字どうしなら空白を1つ入れる
 */
export function joinTexts(before: string, after: string): string {
  if (before === '') return after;
  if (after === '') return before;
  return ASCII_END.test(before) && ASCII_START.test(after) ? `${before} ${after}` : `${before}${after}`;
}

/**
 * 行をつなげて文にする（design.md 4.3 の手順 10）。
 * - 折り返しの行は空白なしでつなぐ（英数字どうしなら空白を1つ）
 * - 行の間が普段の `PARAGRAPH_GAP_RATIO` 倍以上空いている・行頭が「・」「①〜⑳」「(1)」のときは改行を残す
 *
 * @param normalGap 普段の行の間（typicalLineGap。問題の範囲全体から求めたもの）。null なら行の間では判断しない
 */
export function joinLines(lines: readonly TextLine[], normalGap: number | null): string {
  let text = '';
  let previous: TextLine | null = null;
  for (const line of lines) {
    if (previous === null) text = line.text;
    else {
      const paragraph = normalGap !== null && line.y - previous.y >= normalGap * PARAGRAPH_GAP_RATIO;
      text = paragraph || LIST_ITEM_START.test(line.text) ? `${text}\n${line.text}` : joinTexts(text, line.text);
    }
    previous = line;
  }
  return text;
}
