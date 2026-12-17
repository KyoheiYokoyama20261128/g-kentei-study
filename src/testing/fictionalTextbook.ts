/**
 * 架空の教材を、実物と同じ配置の「ページの文字の断片」（PageText[]）にする補助（design.md 4.7）。
 * 解析（parseTextbook）と検証（validateTextbook）のテスト、開発用の FakePdfReader で使う。
 *
 * **中身はすべて自作の架空の問題**（「みかん法」など）。教材の文は使わない（CLAUDE.md）。
 *
 * 再現する配置: A4 横（842 × 595pt）、左の枠が問題・右の枠が答えと解説、1ページに2問、上部の見出し（科目コード入り）、
 * 下部の著作権表示らしき行、番号より少し上にある分類の行、複数行の選択肢・解説、段落・箇条書き、英語の折り返し、
 * 1行を複数の断片に分けたもの。壊し方（選択肢を消す・【正】を2つにする・番号を飛ばす・問題文を年で始める など）は
 * 引数で選べる
 */
import { CHOICE_KEYS, CHOICE_LABELS, type ChoiceKey } from '../domain/question/ChoiceKey';
import { difficultyFromLabel } from '../domain/question/Difficulty';
import { Question } from '../domain/question/Question';
import type { SubjectCode } from '../domain/question/SubjectCode';
import type { PageText, TextFragment } from '../domain/textbook/PageText';

export const PAGE_WIDTH = 842;
export const PAGE_HEIGHT = 595;

const LEFT_X = 40;
const CATEGORY_X = 80;
const RIGHT_X = 400;
const LEFT_SIZE = 10;
const LEFT_STEP = 16;
const RIGHT_SIZE = 9;
const RIGHT_STEP = 13;
/** 1行に入る幅（全角の文字の数で） */
const LEFT_CHARS = 30;
const RIGHT_CHARS = 40;
/** 1ページの1問目・2問目の番号の y */
const NUMBER_Y = [70, 330] as const;
const HEADER_Y = 30;
const FOOTER_Y = 585;
/** これより下に問題の行が来たら、補助の作り方が悪い（ページからはみ出す） */
const CONTENT_LIMIT_Y = 565;

export type DifficultyLabel = '基礎' | '標準' | '応用';

/** 架空の1問（教材の形と同じ欄を持つ）。期待値として、解析の結果と比べるのに使う */
export interface FictionalQuestion {
  readonly number: number;
  readonly major: string;
  readonly minor: string;
  readonly difficultyLabel: DifficultyLabel;
  readonly stem: string;
  /** a〜d の順 */
  readonly choices: readonly string[];
  readonly correctKey: ChoiceKey;
  /** a〜d の順。段落・箇条書きは \n で区切る */
  readonly explanations: readonly string[];
  readonly overallExplanation: string;
  readonly syllabusNote: string;
}

const MAJOR_LETTERS = ['A', 'B', 'C', 'D', 'E'];
const WAYS = ['左から順に', '右から順に', 'まとめて', 'ばらばらに'];
const CORRECT_KEYS: readonly ChoiceKey[] = ['c', 'a', 'd', 'b'];

/**
 * 番号から決まる架空の1問。大分類は5つ × 30問、小分類は大分類ごとに18、難易度は 基礎45・標準75・応用30 になる。
 * いくつかの問題には英語の語・段落・箇条書き・丸数字を入れ、行のつなぎ方を確かめられるようにする
 */
export function fictionalQuestion(number: number): FictionalQuestion {
  const majorIndex = Math.floor((number - 1) / 30) % MAJOR_LETTERS.length;
  const letter = MAJOR_LETTERS[majorIndex] as string;
  const inMajor = (number - 1) % 30;
  const tenth = (number - 1) % 10;
  const difficultyLabel: DifficultyLabel = tenth < 3 ? '基礎' : tenth < 8 ? '標準' : '応用';
  const correctKey = CORRECT_KEYS[number % 4] as ChoiceKey;
  const name = `みかん法${number}`;
  const english = number % 7 === 0;

  const stem = english
    ? `架空の手法「gradient descent variant ${number}」を改良した${name}の説明として、最も適切なものを1つ選べ。`
    : `架空のアルゴリズム「${name}」について述べた次の文のうち、最も適切なものを1つ選べ。なお、この問題は試験用に作った架空のものである。`;
  const choices = CHOICE_KEYS.map((key, i) =>
    key === correctKey
      ? `${name}は、架空のデータを${WAYS[i]}読み込み、架空の結果を一度だけ出す手法である。`
      : `${name}は、架空のデータを${WAYS[i]}読み込み、架空の結果を何度も出し直す手法である。`,
  );
  const explanations = CHOICE_KEYS.map((key, i) =>
    key === correctKey
      ? `正しい。${name}は架空の手法で、データを${WAYS[i]}読み込んだあと、結果を一度だけ出す。${english ? 'This is a fictional explanation for testing only.' : ''}`
      : `誤り。${name}はデータを${WAYS[i]}読み込んでも、結果を何度も出し直すことはない（架空の説明）。`,
  );

  let overallExplanation = `${name}は、架空の果物の名前から付けた架空のアルゴリズムである。実在の手法とは関係がない。`;
  if (number % 5 === 0) overallExplanation += '\n・架空の要点その1。データは一度だけ読む。\n・架空の要点その2。結果は一度だけ出す。';
  if (number % 5 === 1) overallExplanation += '\nここからは次の段落の架空の説明である。段落の間は広く空いている。';
  if (number % 5 === 2) overallExplanation += '\n①架空の手順その1。\n②架空の手順その2。';
  if (english) overallExplanation += 'The fictional method reads data once and outputs once.';

  return {
    number,
    major: `架空の大分類${letter}`,
    minor: `架空の小分類${letter}-${(inMajor % 18) + 1}`,
    difficultyLabel,
    stem,
    choices,
    correctKey,
    explanations,
    overallExplanation,
    syllabusNote: '架空のシラバス（2026年版・基準日2026年4月1日）',
  };
}

/** 壊し方。番号は 1 から */
export interface FictionalCorruptions {
  /** 左の選択肢を1つ消す → choice-count */
  readonly dropChoice?: readonly { number: number; key: ChoiceKey }[];
  /** 右の肢の解説を1つ消す → explanation-count */
  readonly dropExplanation?: readonly { number: number; key: ChoiceKey }[];
  /** 誤りの肢にも【正】を付ける → correct-mark-count */
  readonly extraCorrectMark?: readonly number[];
  /** 正解の肢も【誤】にする → correct-mark-count */
  readonly noCorrectMark?: readonly number[];
  /** 「正答：」に別の記号を書く → answer-mismatch */
  readonly answerMismatch?: readonly number[];
  /** 「正答：」の記号を読めなくする → answer-missing */
  readonly answerUnreadable?: readonly number[];
  /** 「正答：」の行ごと消す（そのページの区切りの数が合わなくなる）→ answer-block-count */
  readonly dropAnswerLine?: readonly number[];
  readonly dropOverall?: readonly number[];
  readonly dropSyllabus?: readonly number[];
  readonly dropStem?: readonly number[];
  /** 分類の行の区切り（> と ｜）を消す → category-unreadable */
  readonly categoryUnreadable?: readonly number[];
  /** 分類の行を2行に折り返す（読めるはず） */
  readonly wrapCategory?: readonly number[];
  /** 問題文を「2026年…」で始め、年を左端の別の断片にする（年を番号と誤認しないはず） */
  readonly yearStem?: readonly number[];
  /** アの選択肢の2行目を「ウ：」で始める（次に来るはずの記号でないので区切らないはず） */
  readonly labelLikeLine?: readonly number[];
  /** 番号の断片だけを消す（読めない番号。前の問題に混ざる） */
  readonly dropNumberFragment?: readonly number[];
  /** 左右とも1問まるごと消す（欠番） */
  readonly omitQuestion?: readonly number[];
  /** この番号の次の問題に、同じ番号を印刷する（重複） */
  readonly duplicateNumber?: readonly number[];
  /** 右の1問分を上下にずらす（pt。負なら上）→ 範囲から外れたら answer-block-position */
  readonly rightOffset?: readonly { number: number; dy: number }[];
}

/**
 * 右側の印（「正答：」「ア：【正】」「総合解説：」「対象：」）の書き方。PDF の作り方・取り出し方の違いを再現する（既定 'plain'）
 * - 'prefixed': 「正答：」の行の左に、番号の断片（`No.0001`）を同じ高さで置く
 * - 'spaced': 印の字を1字ずつの断片にして間を空ける（行にまとめると「正 答 ： ウ」のように空白が入る）
 * - 'compat': 印の「：」を半角にし、正答の記号を半角カナにする
 */
export type FictionalLabelStyle = 'plain' | 'prefixed' | 'spaced' | 'compat';

export interface FictionalTextbookOptions {
  readonly subject?: SubjectCode;
  /** 問題の数（既定 150） */
  readonly count?: number;
  /** 見出しに科目コードを入れる（既定 true） */
  readonly headerSubject?: boolean;
  /** 先頭に表紙のページ（「2026」年の断片を左端に置く）を入れる（既定 true） */
  readonly coverPage?: boolean;
  /** 著作権表示の行の y（既定は下端の帯の中。ページ番号は常に帯の中） */
  readonly footerY?: number;
  readonly labelStyle?: FictionalLabelStyle;
  readonly corrupt?: FictionalCorruptions;
}

// ---- 文字の幅と折り返し ----

/** 架空の教材の1文字の幅（pt）。英数字は 0.55 文字分、空白は 0.3 文字分（testing/minimalPdf.ts で PDF にするときも同じ幅にする） */
export function charWidth(char: string, size: number): number {
  if (char === ' ') return size * 0.3;
  return /[\x21-\x7e]/.test(char) ? size * 0.55 : size;
}

function textWidth(text: string, size: number): number {
  return [...text].reduce((sum, c) => sum + charWidth(c, size), 0);
}

/**
 * 1行に収まるように折り返す。英語の語の途中では切らず、語の間の空白で切ったときは空白を落とす
 * （解析は英数字どうしの行を空白でつなぐので、元の文に戻る）
 */
function wrap(text: string, chars: number, size: number, firstLinePrefixWidth = 0): string[] {
  const limit = chars * size;
  const units = text.match(/[A-Za-z0-9.,()-]+| |[^A-Za-z0-9.,() -]/g) ?? [];
  const lines: string[] = [];
  let line = '';
  let width = firstLinePrefixWidth;
  for (const unit of units) {
    const w = textWidth(unit, size);
    if (line !== '' && width + w > limit) {
      lines.push(line.replace(/ $/, ''));
      line = unit === ' ' ? '' : unit;
      width = unit === ' ' ? 0 : w;
    } else {
      line += unit;
      width += w;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

// ---- ページを組み立てる ----

interface Line {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  /** 断片を分けない（番号など） */
  readonly single?: boolean;
  /** 先頭のこの字数（印）を、1字ずつ間を空けた断片にする（labelStyle 'spaced'） */
  readonly spacedLabel?: number;
}

/** 'spaced' の印の字の間（文字の高さの割合。行にまとめると空白が入る大きさ） */
const SPACED_GAP_RATIO = 0.4;

/** 1行を断片にする。長い行は真ん中で2つに分ける（pdf.js も1行を複数の断片で返すことがある） */
function fragmentsOf(line: Line): TextFragment[] {
  const chars = [...line.text];
  const make = (text: string, x: number): TextFragment => ({ text, x, y: line.y, width: textWidth(text, line.size), height: line.size });
  if (line.spacedLabel !== undefined && line.spacedLabel > 0) {
    const out: TextFragment[] = [];
    let x = line.x;
    for (const char of chars.slice(0, line.spacedLabel)) {
      out.push(make(char, x));
      x += charWidth(char, line.size) + line.size * SPACED_GAP_RATIO;
    }
    const rest = chars.slice(line.spacedLabel).join('');
    return rest === '' ? out : [...out, ...fragmentsOf({ text: rest, x, y: line.y, size: line.size })];
  }
  if (line.single === true || chars.length < 8) return [make(line.text, line.x)];
  const half = Math.floor(chars.length / 2);
  const first = chars.slice(0, half).join('');
  return [make(first, line.x), make(chars.slice(half).join(''), line.x + textWidth(first, line.size))];
}

const has = (list: readonly number[] | undefined, n: number) => list?.includes(n) ?? false;

/** 段落（\n）ごとに折り返した行。段落の区切りは、箇条書き・丸数字なら普段の行の間、それ以外は広く空ける */
function paragraphLines(text: string, prefix: string, chars: number, size: number): { text: string; extraGap: boolean }[] {
  const out: { text: string; extraGap: boolean }[] = [];
  text.split('\n').forEach((paragraph, p) => {
    const prefixed = p === 0 ? prefix : '';
    wrap(paragraph, chars, size, textWidth(prefixed, size)).forEach((piece, i) => {
      const listItem = /^(?:・|[①-⑳])/u.test(paragraph);
      out.push({ text: i === 0 ? `${prefixed}${piece}` : piece, extraGap: p > 0 && i === 0 && !listItem });
    });
  });
  return out;
}

function leftLines(q: FictionalQuestion, numberY: number, corrupt: FictionalCorruptions): Line[] {
  const n = q.number;
  const lines: Line[] = [];
  let y = numberY - 6; // 分類の行は番号より少し上
  const push = (text: string, x = LEFT_X) => {
    lines.push({ text, x, y, size: LEFT_SIZE });
    y += LEFT_STEP;
  };

  const separator = has(corrupt.categoryUnreadable, n) ? [' ', ' '] : [' > ', ' ｜ '];
  const category = `${q.major}${separator[0]}${q.minor}${separator[1]}難易度：${q.difficultyLabel}`;
  if (has(corrupt.wrapCategory, n)) {
    const cut = Math.floor(category.length / 2);
    push(category.slice(0, cut), CATEGORY_X);
    push(category.slice(cut), LEFT_X);
  } else push(category, CATEGORY_X);

  if (!has(corrupt.dropStem, n)) {
    const stem = has(corrupt.yearStem, n) ? `2026年に発表された${q.stem}` : q.stem;
    for (const piece of wrap(stem, LEFT_CHARS, LEFT_SIZE)) push(piece);
  }

  CHOICE_KEYS.forEach((key, i) => {
    if (corrupt.dropChoice?.some((d) => d.number === n && d.key === key)) return;
    const label = `${CHOICE_LABELS[i]}：`;
    const text = q.choices[i] as string;
    const pieces = wrap(text, LEFT_CHARS, LEFT_SIZE, textWidth(label, LEFT_SIZE));
    pieces.forEach((piece, j) => push(j === 0 ? `${label}${piece}` : piece));
    if (key === 'a' && has(corrupt.labelLikeLine, n)) push('ウ：架空の注記（選択肢の続き）。');
  });
  return lines;
}

/** 左の問題の、年を左端の別の断片にした形（「2026」+「年に…」） */
function leftFragments(lines: readonly Line[], yearStem: boolean): TextFragment[] {
  return lines.flatMap((line) => {
    if (yearStem && line.text.startsWith('2026年')) {
      const year: TextFragment = { text: '2026', x: line.x, y: line.y, width: textWidth('2026', line.size), height: line.size };
      const rest = line.text.slice(4);
      return [year, { text: rest, x: line.x + year.width, y: line.y, width: textWidth(rest, line.size), height: line.size }];
    }
    return fragmentsOf(line);
  });
}

const HALFWIDTH_LABELS: Readonly<Record<string, string>> = { ア: 'ｱ', イ: 'ｲ', ウ: 'ｳ', エ: 'ｴ' };

function rightLines(q: FictionalQuestion, startY: number, corrupt: FictionalCorruptions, style: FictionalLabelStyle): Line[] {
  const n = q.number;
  const lines: Line[] = [];
  let y = startY;
  const colon = style === 'compat' ? ':' : '：';
  /** prefix はその行の先頭の印（'spaced' のとき1字ずつにする） */
  const push = (text: string, extraGap = false, prefix = '') => {
    if (extraGap) y += RIGHT_STEP;
    const spacedLabel = style === 'spaced' && prefix !== '' ? [...prefix].length : undefined;
    lines.push({ text, x: RIGHT_X, y, size: RIGHT_SIZE, ...(spacedLabel === undefined ? {} : { spacedLabel }) });
    y += RIGHT_STEP;
  };

  if (!has(corrupt.dropAnswerLine, n)) {
    const correctIndex = CHOICE_KEYS.indexOf(q.correctKey);
    const shown = has(corrupt.answerMismatch, n)
      ? (CHOICE_LABELS[(correctIndex + 1) % 4] as string)
      : has(corrupt.answerUnreadable, n)
        ? '？'
        : (CHOICE_LABELS[correctIndex] as string);
    const label = `正答${colon}`;
    const answer = `${label}${style === 'compat' ? (HALFWIDTH_LABELS[shown] ?? shown) : shown}`;
    if (style === 'prefixed') {
      // 番号の断片の右に、同じ高さで「正答：」
      lines.push({ text: `No.${String(n).padStart(4, '0')}`, x: RIGHT_X, y, size: RIGHT_SIZE, single: true });
      lines.push({ text: answer, x: RIGHT_X + 60, y, size: RIGHT_SIZE, single: true });
      y += RIGHT_STEP;
    } else push(answer, false, label);
  }
  CHOICE_KEYS.forEach((key, i) => {
    if (corrupt.dropExplanation?.some((d) => d.number === n && d.key === key)) return;
    const correct = key === q.correctKey;
    const markCorrect = (correct && !has(corrupt.noCorrectMark, n)) || (!correct && has(corrupt.extraCorrectMark, n) && i === (CHOICE_KEYS.indexOf(q.correctKey) + 1) % 4);
    const prefix = `${CHOICE_LABELS[i]}${colon}${markCorrect ? '【正】' : '【誤】'}`;
    paragraphLines(q.explanations[i] as string, prefix, RIGHT_CHARS, RIGHT_SIZE).forEach((piece, j) => push(piece.text, piece.extraGap, j === 0 ? prefix : ''));
  });
  if (!has(corrupt.dropOverall, n)) {
    const prefix = `総合解説${colon}`;
    paragraphLines(q.overallExplanation, prefix, RIGHT_CHARS, RIGHT_SIZE).forEach((piece, j) => push(piece.text, piece.extraGap, j === 0 ? prefix : ''));
  }
  if (!has(corrupt.dropSyllabus, n)) push(`対象${colon}${q.syllabusNote}`, false, `対象${colon}`);
  return lines;
}

function assertInsidePage(lines: readonly Line[], number: number): void {
  for (const line of lines) {
    if (line.y > CONTENT_LIMIT_Y) throw new Error(`架空の教材の補助: ${number} 問目がページからはみ出します（y=${line.y}）`);
  }
}

/**
 * 架空の教材のページ。既定は GK02・150問・表紙つき・全問合格する形
 */
export function fictionalTextbookPages(options: FictionalTextbookOptions = {}): PageText[] {
  const subject = options.subject ?? 'GK02';
  const count = options.count ?? 150;
  const corrupt = options.corrupt ?? {};
  const headerSubject = options.headerSubject ?? true;
  const pages: PageText[] = [];

  const header = (pageNumber: number): Line[] => [
    { text: `${headerSubject ? `${subject} ` : ''}架空の問題集 第${pageNumber}部`, x: LEFT_X, y: HEADER_Y, size: 11 },
    { text: '解答・解説（架空）', x: RIGHT_X, y: HEADER_Y, size: 11 },
  ];
  const footer = (pageNumber: number): Line[] => [
    { text: '© 2026 架空の出版社 無断転載禁止', x: 300, y: options.footerY ?? FOOTER_Y, size: 8 },
    { text: `- ${pageNumber} -`, x: 600, y: FOOTER_Y, size: 8, single: true },
  ];

  if (options.coverPage ?? true) {
    const cover: Line[] = [
      { text: `${headerSubject ? `${subject} ` : ''}架空の問題集`, x: 200, y: 200, size: 24 },
      { text: '2026', x: LEFT_X, y: 260, size: 14, single: true },
      { text: '年版（架空）', x: LEFT_X + textWidth('2026', 14), y: 260, size: 14 },
      { text: '目次（架空）', x: RIGHT_X, y: 300, size: 14 },
    ];
    pages.push({ pageNumber: 1, width: PAGE_WIDTH, height: PAGE_HEIGHT, fragments: [...cover, ...footer(1)].flatMap(fragmentsOf) });
  }

  // 消す問題を除いた並び。2問ずつページに置く
  const numbers = Array.from({ length: count }, (_, i) => i + 1).filter((n) => !has(corrupt.omitQuestion, n));
  for (let i = 0; i < numbers.length; i += 2) {
    const pageNumber = pages.length + 1;
    const fragments: TextFragment[] = [...header(pageNumber), ...footer(pageNumber)].flatMap(fragmentsOf);
    let rightY = 0;
    numbers.slice(i, i + 2).forEach((n, slot) => {
      const q = fictionalQuestion(n);
      const numberY = NUMBER_Y[slot] as number;
      // 重複: 前の番号が duplicateNumber に入っていれば、同じ番号を印刷する
      const printed = has(corrupt.duplicateNumber, n - 1) ? n - 1 : n;
      if (!has(corrupt.dropNumberFragment, n)) {
        const text = String(printed).padStart(4, '0');
        fragments.push({ text, x: LEFT_X, y: numberY, width: textWidth(text, LEFT_SIZE), height: LEFT_SIZE });
      }
      const left = leftLines(q, numberY, corrupt);
      assertInsidePage(left, n);
      const nextTop = (NUMBER_Y[1] as number) - 14;
      if (slot === 0 && left.some((l) => l.y >= nextTop)) throw new Error(`架空の教材の補助: ${n} 問目が次の問題に重なります`);
      fragments.push(...leftFragments(left, has(corrupt.yearStem, n)));

      const offset = corrupt.rightOffset?.find((o) => o.number === n)?.dy ?? 0;
      const right = rightLines(q, Math.max(numberY + offset, rightY), corrupt, options.labelStyle ?? 'plain');
      assertInsidePage(right, n);
      fragments.push(...right.flatMap(fragmentsOf));
      rightY = (right[right.length - 1]?.y ?? numberY) + RIGHT_STEP * 2;
    });
    pages.push({ pageNumber, width: PAGE_WIDTH, height: PAGE_HEIGHT, fragments });
  }
  return pages;
}

/** 架空の1問を、解析を通さずにそのまま問題（Question）にしたもの（保存・出題のテスト用） */
export function fictionalQuestionModel(subject: SubjectCode, number: number): Question {
  const q = fictionalQuestion(number);
  return Question.create({
    subject,
    number,
    majorCategory: q.major,
    minorCategory: q.minor,
    difficulty: difficultyFromLabel(q.difficultyLabel)!,
    stem: q.stem,
    choices: CHOICE_KEYS.map((key, i) => ({ key, text: q.choices[i]!, explanation: q.explanations[i]! })),
    correctKey: q.correctKey,
    overallExplanation: q.overallExplanation,
    syllabusNote: q.syllabusNote,
    reference: null,
    source: 'textbook',
  });
}
