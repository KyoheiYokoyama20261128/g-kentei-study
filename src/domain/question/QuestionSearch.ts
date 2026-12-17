import type { ChoiceKey } from './ChoiceKey';
import type { Question } from './Question';
import { QuestionId } from './QuestionId';

/**
 * 問題の検索（design.md 2.2。PR 24）。端末の中の問題だけを探す（外には送らない。CLAUDE.md）。
 * 探すのは問題 ID・分類（大分類・小分類）・問題文・選択肢・肢ごとの解説・総合解説。
 * 比べるときは文字ごとに NFKC で正規化し（全角の英数字と半角、半角カナと全角をそろえる）、英字の大文字・小文字をそろえ、空白・改行は無視する。
 * 語は空白で区切り、すべての語を含む問題を当たりにする（語ごとに別の欄でもよい）
 */

/** 当たった欄（問題文・選択肢・肢ごとの解説・総合解説・分類・問題 ID） */
export type SearchField = 'stem' | 'choice' | 'choiceExplanation' | 'overall' | 'category' | 'id';

/** 当たった箇所（最初の語が最初に見つかった欄と位置。前後を抜き出して出すのに使う） */
export interface SearchMatch {
  readonly field: SearchField;
  /** 選択肢・肢ごとの解説のときの肢（教材の記号）。ほかは null */
  readonly key: ChoiceKey | null;
  /** その欄の文（もとのまま） */
  readonly text: string;
  /** 当たった範囲（text の中の位置。[start, end)） */
  readonly start: number;
  readonly end: number;
}

export interface SearchHit {
  readonly question: Question;
  readonly match: SearchMatch;
}

interface Normalized {
  /** 正規化した文 */
  readonly text: string;
  /** 正規化した文の i 文字目が、もとの文のどこから始まる文字か（長さは text.length + 1。最後はもとの文の長さ） */
  readonly origin: readonly number[];
}

const SPACE = /\s/u;

/** 1文字ずつ正規化する（位置をもとの文に戻せるように） */
function normalize(text: string): Normalized {
  let out = '';
  const origin: number[] = [];
  let index = 0;
  for (const char of text) {
    if (!SPACE.test(char)) {
      const normalized = char.normalize('NFKC').toLowerCase().replace(/\s/gu, '');
      for (let i = 0; i < normalized.length; i++) origin.push(index);
      out += normalized;
    }
    index += char.length;
  }
  origin.push(text.length);
  return { text: out, origin };
}

/** 検索の語（空白で区切り、正規化する。空の語は除く） */
export function searchTerms(query: string): string[] {
  return query
    .split(/\s+/u)
    .map((term) => normalize(term).text)
    .filter((term) => term !== '');
}

/** 探せる長さか（語の文字数の合計が minLength 以上） */
export function isSearchable(query: string, minLength: number): boolean {
  return searchTerms(query).join('').length >= minLength;
}

interface Field {
  readonly field: SearchField;
  readonly key: ChoiceKey | null;
  readonly text: string;
  readonly normalized: Normalized;
}

/** 探す欄（当たった箇所を選ぶ順。問題文を先に） */
function fieldsOf(question: Question): Field[] {
  const raw: { field: SearchField; key: ChoiceKey | null; text: string }[] = [
    { field: 'stem', key: null, text: question.stem },
    ...question.choices.map((c) => ({ field: 'choice' as const, key: c.key, text: c.text })),
    ...question.choices.map((c) => ({ field: 'choiceExplanation' as const, key: c.key, text: c.explanation })),
    { field: 'overall', key: null, text: question.overallExplanation },
    { field: 'category', key: null, text: `${question.majorCategory} ${question.minorCategory}` },
    { field: 'id', key: null, text: question.id },
  ];
  return raw.map((f) => ({ ...f, normalized: normalize(f.text) }));
}

/** 語の当たった箇所（もとの文の位置） */
function matchIn(field: Field, term: string): SearchMatch | null {
  const at = field.normalized.text.indexOf(term);
  if (at < 0) return null;
  const { origin } = field.normalized;
  // 最後の文字のもとの1文字の終わり（正規化で1文字が数文字になったときも、もとの1文字ぶんを含める。後ろの空白は含めない）
  const lastOrigin = origin[at + term.length - 1]!;
  const end = lastOrigin + ((field.text.codePointAt(lastOrigin) ?? 0) > 0xffff ? 2 : 1);
  return { field: field.field, key: field.key, text: field.text, start: origin[at]!, end };
}

/**
 * 問題を探す。語の文字数の合計が minLength 未満なら空。当たった問題を ID の順（科目 → 番号、追加した問題は後）に返す
 */
export function searchQuestions(questions: readonly Question[], query: string, options: { readonly minLength: number }): SearchHit[] {
  if (!isSearchable(query, options.minLength)) return [];
  const terms = searchTerms(query);
  const first = terms[0]!;
  const hits: SearchHit[] = [];
  for (const question of questions) {
    const fields = fieldsOf(question);
    if (!terms.every((term) => fields.some((f) => f.normalized.text.includes(term)))) continue;
    const match = fields.map((f) => matchIn(f, first)).find((m) => m !== null);
    if (match !== undefined && match !== null) hits.push({ question, match });
  }
  return hits.sort((a, b) => QuestionId.compare(a.question.id, b.question.id));
}
