/**
 * 印（「正答：」「ア：」「総合解説：」など）を探すための文字の形（design.md 4.3 の手順 5・8・9）。
 *
 * 同じ印でも、PDF の作り方と pdf.js の取り出し方で、字の間に空白が入る・全角と半角が違う・互換の字（半角カナ・縦書き用の
 * 記号など）になることがある。印を探すときだけ、字を普通の形に直し（NFKC。全角の「：」は半角の「:」になる）、
 * 空白と幅の無い字を除いた「詰めた形」で比べる。問題文・解説の文は元のまま残す（印の後ろの文は元の文から切り出す）
 */

/** 詰めた形で除く字（空白・改行・全角の空白・幅の無い字） */
const INVISIBLE = /[\s\u200b-\u200d\u2060\ufeff]/u;
const LEADING_INVISIBLE = /^[\s\u200b-\u200d\u2060\ufeff]+/u;

export interface CompactText {
  /** 詰めた形 */
  readonly text: string;
  /** 詰めた形の i 番目（UTF-16 の位置）の字を作った、元の文の字の終わりの位置 */
  readonly ends: readonly number[];
}

/** 詰めた形にする（元の文の位置との対応も持つ） */
export function compactText(original: string): CompactText {
  let text = '';
  const ends: number[] = [];
  let index = 0;
  for (const char of original) {
    index += char.length;
    if (INVISIBLE.test(char)) continue;
    const normalized = char.normalize('NFKC').replace(/\s/gu, '');
    text += normalized;
    for (let i = 0; i < normalized.length; i++) ends.push(index);
  }
  return { text, ends };
}

/**
 * 文の先頭が印なら、印の後ろの元の文（先頭の空白を除く）。印でなければ null。
 * pattern は詰めた形に対する、先頭（^）から合わせる正規表現（`g`・`y` は付けない）
 */
export function afterLabel(original: string, pattern: RegExp): string | null {
  const compact = compactText(original);
  const match = pattern.exec(compact.text);
  if (match === null || match.index !== 0) return null;
  const end = match[0].length === 0 ? 0 : (compact.ends[match[0].length - 1] as number);
  return original.slice(end).replace(LEADING_INVISIBLE, '');
}

/** 行の中の「正答：」（詰めた形での位置と、後ろの記号） */
export interface AnswerLabel {
  /** 「正答：」の前にある字の数（詰めた形で） */
  readonly prefixLength: number;
  /** 「正答：」の直後の ア〜エ（無ければ null） */
  readonly answerLabel: string | null;
}

/**
 * 行の中から「正答：」を探す。印の前に短い見出し（番号・記号など）があってもよいが、
 * 前の部分が prefixMax 字より長い・句点（。）を含むなら文の中の言葉として扱い、印とみなさない
 */
export function findAnswerLabel(original: string, label: RegExp, prefixMax: number): AnswerLabel | null {
  const { text } = compactText(original);
  const match = label.exec(text);
  if (match === null) return null;
  const prefix = text.slice(0, match.index);
  if (prefix.length > prefixMax || prefix.includes('。')) return null;
  const after = text.slice(match.index + match[0].length);
  const answer = /^[アイウエ]/u.exec(after);
  return { prefixLength: prefix.length, answerLabel: answer === null ? null : answer[0] };
}

/** 調べるときにそのまま見せてよい字（印に使う字と記号だけ。教材の文の字は種類にする） */
const SHOWN_AS_IS = new Set([...'正答総合解説対象難易度：:【】・>＞|｜']);

/**
 * 文の先頭の「字の種類の並び」（解析がうまくいかないときの調査用。design.md 4.5）。
 * **教材の文は出さない**: 印に使う字と ASCII の記号以外は、漢字「漢」・ひらがな「か」・カタカナ「カ」（ア〜エも）・英字「A」・
 * 数字「0」・空白「_」にし、それ以外の字（互換の字・私用の字など）は符号（U+XXXX）で示す
 */
export function textShape(original: string, max: number): string {
  const parts: string[] = [];
  for (const char of original) {
    if (parts.length >= max) {
      parts.push('…');
      break;
    }
    const code = char.codePointAt(0) as number;
    if (SHOWN_AS_IS.has(char)) parts.push(char);
    else if (char === ' ') parts.push('_');
    else if (/[A-Za-z]/u.test(char)) parts.push('A');
    else if (/[0-9]/u.test(char)) parts.push('0');
    else if (/[!-/:-@[-`{-~]/u.test(char)) parts.push(char);
    else if (code >= 0x4e00 && code <= 0x9fff) parts.push('漢');
    else if (code >= 0x3041 && code <= 0x309f) parts.push('か');
    else if (code >= 0x30a1 && code <= 0x30fa) parts.push('カ');
    else parts.push(`U+${code.toString(16).toUpperCase().padStart(4, '0')}`);
  }
  return parts.join(' ');
}
