import { CHOICE_LABELS, choiceKeyFromLabel, type ChoiceKey } from '../question/ChoiceKey';
import { difficultyFromLabel, type Difficulty } from '../question/Difficulty';
import { isSubjectCode, type SubjectCode } from '../question/SubjectCode';
import type { BookIssue } from './importIssues';
import { afterLabel, compactText, findAnswerLabel, textShape } from './labelMatch';
import { groupIntoLines, joinLines, joinTexts, typicalLineGap, type TextLine } from './lineLayout';
import type { PageText, TextFragment } from './PageText';
import {
  ANSWER_LABEL,
  ANSWER_PREFIX_MAX,
  CATEGORY_LINE_PATTERN,
  CATEGORY_MAX_LINES,
  COPYRIGHT_PATTERN,
  choiceLabelPattern,
  CORRECT_MARK,
  DIFFICULTY_MARK,
  FOOTER_BAND,
  FOOTER_SEARCH_HEIGHT,
  LEFT_COLUMN_RATIO,
  NUMBER_MAX_X,
  NUMBER_PATTERN,
  OVERALL_LABEL,
  QUESTIONS_PER_BOOK,
  REGION_TOP_ABOVE_NUMBER,
  SHAPE_LENGTH,
  SUBJECT_CODE_PATTERN,
  SYLLABUS_LABEL,
  WRONG_MARK,
} from './textbookFormat';

/** 分類の行（大分類・小分類・難易度） */
export interface DraftCategory {
  readonly major: string;
  readonly minor: string;
  readonly difficulty: Difficulty;
}

export interface DraftChoice {
  readonly key: ChoiceKey;
  readonly text: string;
}

/** 肢ごとの解説。mark は【正】【誤】の印（読めなければ null） */
export interface DraftExplanation {
  readonly key: ChoiceKey;
  readonly mark: 'correct' | 'wrong' | null;
  readonly text: string;
}

/** 問題の下書き（読めた欄だけ埋める。読めなかった欄は null・空の配列。design.md 2.3） */
export interface QuestionDraft {
  readonly number: number;
  readonly pageNumber: number;
  readonly category: DraftCategory | null;
  readonly stem: string | null;
  /** 読めた順（ア〜エの順に、次に来るはずの記号だけで区切る） */
  readonly choices: readonly DraftChoice[];
  /** そのページの「正答：」の数が問題の数と同じで、右側の1問分を当てられたか */
  readonly answerBlockFound: boolean;
  /** 「正答：」の行が、左の番号の境目で区切った範囲の外にある（参考） */
  readonly answerBlockOutsideRegion: boolean;
  /** 「正答：」の記号（ア〜エ → a〜d）。行が無い・記号が読めなければ null */
  readonly answerKey: ChoiceKey | null;
  readonly explanations: readonly DraftExplanation[];
  readonly overallExplanation: string | null;
  readonly syllabusNote: string | null;
}

/**
 * 「正答：」の数が問題の数と合わなかったページの調査用の情報（design.md 4.5）。
 * **教材の文は入れない**: 数と、字の種類の並び（textShape）だけ
 */
export interface AnswerPageCheck {
  readonly pageNumber: number;
  /** 左の番号の数（そのページの問題の数） */
  readonly questions: number;
  /** 「正答：」として区切りにした行の数 */
  readonly answerLines: number;
  /** 右の行の数 */
  readonly rightLines: number;
  /** 右で「正答」を含む行の数（詰めた形。区切りにしなかったものも数える） */
  readonly rightWithWord: number;
  /** 右で「答」を含む行の数 */
  readonly rightWithChar: number;
  /** 左で「正答」を含む行の数（左右の境目からはみ出していないか） */
  readonly leftWithWord: number;
  /** 問題ごとに、番号の境目より下にある右の最初の行の先頭の字の種類 */
  readonly topShapes: readonly string[];
  /** 右で最初に「答」が出てくるところの前後の字の種類（無ければ null） */
  readonly answerCharShape: string | null;
}

export interface ParsedTextbook {
  /** 見出し → ファイル名の順に探した科目。分からなければ null（画面で選ぶ。design.md 8.2 Q1） */
  readonly subject: SubjectCode | null;
  /** 番号の順 */
  readonly drafts: readonly QuestionDraft[];
  /** 冊の単位の問題点（欠番・重複・問題が0件・科目が分からない） */
  readonly bookIssues: readonly BookIssue[];
  /** 「正答：」の数が合わなかったページ（ページの順。調査用） */
  readonly pageChecks: readonly AnswerPageCheck[];
}

interface AcceptedNumber {
  readonly number: number;
  readonly fragment: TextFragment;
  readonly top: number;
}

/** 番号の候補から「次に来るはずの番号」だけを採る（年の誤認対策・数え直し。design.md 4.3 の手順 3） */
class NumberSequence {
  private expected = 1;
  readonly missing: number[] = [];

  /** 採るなら番号、採らないなら null */
  accept(candidate: number): number | null {
    if (candidate === this.expected) {
      this.expected++;
      return candidate;
    }
    // 次の番号が見つからないまま、それより大きく 150 以下の番号が現れたら、そこから数え直す（年は 150 より大きい）
    if (candidate > this.expected && candidate <= QUESTIONS_PER_BOOK) {
      for (let n = this.expected; n < candidate; n++) this.missing.push(n);
      this.expected = candidate + 1;
      return candidate;
    }
    // もう出た番号がまた出た（重複）。後ろの問題に混ざらないよう区切りにはし、検証で重複として扱う
    if (candidate >= 1 && candidate < this.expected) return candidate;
    return null;
  }

  /** 最後まで読んだ後、出てこなかった番号 */
  finish(): number[] {
    for (let n = this.expected; n <= QUESTIONS_PER_BOOK; n++) this.missing.push(n);
    this.expected = QUESTIONS_PER_BOOK + 1;
    return this.missing;
  }
}

/** 行の先頭が記号の印（`ア：`）なら、印の後ろの文 */
function startsWithLabel(text: string, label: string): string | null {
  return afterLabel(text, choiceLabelPattern(label));
}

/** 右側の1問分の始まり（「正答：」の行。前に短い見出しがあってもよい） */
function isAnswerLine(line: TextLine): boolean {
  return findAnswerLabel(line.text, ANSWER_LABEL, ANSWER_PREFIX_MAX) !== null;
}

const containsWord = (word: string) => (line: TextLine) => compactText(line.text).text.includes(word);

function withText(line: TextLine, text: string): TextLine {
  return { ...line, text };
}

function isCopyrightLine(line: TextLine, page: PageText): boolean {
  return line.y > page.height - FOOTER_SEARCH_HEIGHT && COPYRIGHT_PATTERN.test(line.text);
}

function textOrNull(text: string): string | null {
  return text.trim() === '' ? null : text;
}

/** 左側の1問分（分類の行・問題文・選択肢）を読む（design.md 4.3 の手順 8） */
function readLeft(lines: readonly TextLine[]): Pick<QuestionDraft, 'category' | 'stem' | 'choices'> {
  const normalGap = typicalLineGap(lines);

  // 分類の行: 先頭から「難易度：」を含むところまで（改行されることがある）
  let category: DraftCategory | null = null;
  let stemStart = 0;
  let joined = '';
  for (let i = 0; i < Math.min(CATEGORY_MAX_LINES, lines.length); i++) {
    joined = joinTexts(joined, (lines[i] as TextLine).text);
    const match = CATEGORY_LINE_PATTERN.exec(joined);
    const difficulty = match === null ? null : difficultyFromLabel(match[3] ?? '');
    if (match !== null && difficulty !== null) {
      category = { major: (match[1] ?? '').trim(), minor: (match[2] ?? '').trim(), difficulty };
      stemStart = i + 1;
      break;
    }
    if (DIFFICULTY_MARK.test((lines[i] as TextLine).text)) {
      // 印はあるのに読めない（形が違う）。問題文はその次から
      stemStart = i + 1;
      break;
    }
  }

  // 問題文と選択肢: 次に来るはずの記号（ア → イ → ウ → エ）の行だけを区切りとみなす（文中の「イ：」で切らない）
  const stem: TextLine[] = [];
  const choices: { key: ChoiceKey; lines: TextLine[] }[] = [];
  for (const line of lines.slice(stemStart)) {
    const label = CHOICE_LABELS[choices.length];
    const rest = label === undefined ? null : startsWithLabel(line.text, label);
    if (rest !== null && label !== undefined) {
      choices.push({ key: choiceKeyFromLabel(label) as ChoiceKey, lines: rest === '' ? [] : [withText(line, rest)] });
    } else if (choices.length > 0) (choices[choices.length - 1] as { lines: TextLine[] }).lines.push(line);
    else stem.push(line);
  }

  return {
    category,
    stem: textOrNull(joinLines(stem, normalGap)),
    choices: choices.map((c) => ({ key: c.key, text: joinLines(c.lines, normalGap) })),
  };
}

type RightPart = Pick<QuestionDraft, 'answerKey' | 'explanations' | 'overallExplanation' | 'syllabusNote'>;

/** 右側の1問分（正答・肢ごとの解説・総合解説・対象）を読む（design.md 4.3 の手順 9）。先頭は「正答：」の行 */
function readRight(lines: readonly TextLine[]): RightPart {
  const normalGap = typicalLineGap(lines);
  const answerLabel = findAnswerLabel((lines[0] as TextLine).text, ANSWER_LABEL, ANSWER_PREFIX_MAX)?.answerLabel ?? null;
  const answerKey = answerLabel === null ? null : choiceKeyFromLabel(answerLabel);

  const explanations: { key: ChoiceKey; mark: DraftExplanation['mark']; lines: TextLine[] }[] = [];
  let overall: TextLine[] | null = null;
  let syllabus: TextLine[] | null = null;
  for (const line of lines.slice(1)) {
    if (syllabus !== null) {
      syllabus.push(line);
      continue;
    }
    const syllabusRest = afterLabel(line.text, SYLLABUS_LABEL);
    if (syllabusRest !== null) {
      syllabus = syllabusRest === '' ? [] : [withText(line, syllabusRest)];
      continue;
    }
    if (overall !== null) {
      overall.push(line);
      continue;
    }
    const overallRest = afterLabel(line.text, OVERALL_LABEL);
    if (overallRest !== null) {
      overall = overallRest === '' ? [] : [withText(line, overallRest)];
      continue;
    }
    const label = CHOICE_LABELS[explanations.length];
    const rest = label === undefined ? null : startsWithLabel(line.text, label);
    if (rest !== null && label !== undefined) {
      const afterCorrect = afterLabel(rest, CORRECT_MARK);
      const afterWrong = afterCorrect === null ? afterLabel(rest, WRONG_MARK) : null;
      const mark = afterCorrect !== null ? 'correct' : afterWrong !== null ? 'wrong' : null;
      const text = (afterCorrect ?? afterWrong ?? rest).trim();
      explanations.push({ key: choiceKeyFromLabel(label) as ChoiceKey, mark, lines: text === '' ? [] : [withText(line, text)] });
    } else if (explanations.length > 0) (explanations[explanations.length - 1] as { lines: TextLine[] }).lines.push(line);
    // 最初の肢の解説より前の行（「正答：」の行の続きなど）は読まない
  }

  return {
    answerKey,
    explanations: explanations.map((e) => ({ key: e.key, mark: e.mark, text: joinLines(e.lines, normalGap) })),
    overallExplanation: overall === null ? null : textOrNull(joinLines(overall, normalGap)),
    syllabusNote: syllabus === null ? null : textOrNull(joinLines(syllabus, normalGap)),
  };
}

const EMPTY_RIGHT: RightPart = { answerKey: null, explanations: [], overallExplanation: null, syllabusNote: null };

/** 見出しの文字から科目コードを探す。いちばん多く出たもの（同じ数なら決めない） */
function subjectFromHeaders(headers: readonly string[]): SubjectCode | null {
  const counts = new Map<SubjectCode, number>();
  for (const text of headers) {
    for (const match of text.matchAll(SUBJECT_CODE_PATTERN)) {
      if (isSubjectCode(match[0])) counts.set(match[0], (counts.get(match[0]) ?? 0) + 1);
    }
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const [first, second] = ranked;
  if (first === undefined || (second !== undefined && second[1] === first[1])) return null;
  return first[0];
}

function subjectFromFileName(fileName: string): SubjectCode | null {
  const codes = new Set([...fileName.toUpperCase().matchAll(SUBJECT_CODE_PATTERN)].map((m) => m[0]));
  const [only] = codes;
  return codes.size === 1 && only !== undefined && isSubjectCode(only) ? only : null;
}

/**
 * ページ → 問題の下書きと、冊の単位の問題点（design.md 4.3）。pdf.js に依存しない純粋な関数。
 * 下書きの検証（合格・不合格）は validateTextbook で行う
 */
export function parseTextbook(pages: readonly PageText[], hint: { fileName: string }): ParsedTextbook {
  const sequence = new NumberSequence();
  const drafts: QuestionDraft[] = [];
  const headers: string[] = [];
  const pageChecks: AnswerPageCheck[] = [];

  for (const page of pages) {
    const split = page.width * LEFT_COLUMN_RATIO;
    // 下端の帯（著作権表示など）は問題に混ぜない
    const body = page.fragments.filter((f) => f.text.trim() !== '' && f.y <= page.height - FOOTER_BAND);
    // 1. 行にまとめるより先に左右に分ける
    const left = body.filter((f) => f.x < split);
    const right = body.filter((f) => f.x >= split);

    // 2・3. 左の端の4桁の数字から、次に来るはずの番号だけを採る
    const accepted: AcceptedNumber[] = [];
    const candidates = left.filter((f) => NUMBER_PATTERN.test(f.text.trim()) && f.x < NUMBER_MAX_X).sort((a, b) => a.y - b.y);
    for (const fragment of candidates) {
      const number = sequence.accept(Number(fragment.text.trim()));
      if (number !== null) accepted.push({ number, fragment, top: fragment.y - REGION_TOP_ABOVE_NUMBER });
    }

    // 6. 見出し（最初の境目より上）は問題に入れず、科目コードを探すのに使う
    const firstTop = accepted[0]?.top ?? Infinity;
    const leftLines = (fragments: readonly TextFragment[]) => groupIntoLines(fragments).filter((l) => !isCopyrightLine(l, page));
    headers.push(...leftLines(left.filter((f) => f.y < firstTop)).map((l) => l.text));

    // 5. 右側は「正答：」の行で区切る。最初の「正答：」より上は見出し
    const rightLines = groupIntoLines(right).filter((l) => !isCopyrightLine(l, page));
    const answerStarts = rightLines.flatMap((line, index) => (isAnswerLine(line) ? [index] : []));
    headers.push(...rightLines.slice(0, answerStarts[0] ?? rightLines.length).map((l) => l.text));
    const blocks = answerStarts.map((start, i) => rightLines.slice(start, answerStarts[i + 1] ?? rightLines.length));
    const blocksMatch = blocks.length === accepted.length;
    if (!blocksMatch && accepted.length > 0) {
      pageChecks.push(checkAnswerPage(page.pageNumber, accepted, rightLines, answerStarts.length, groupIntoLines(left)));
    }

    // 4. 番号の 14pt 上から、次の問題の境目（またはページの下端）までがその問題
    accepted.forEach((current, i) => {
      const bottom = accepted[i + 1]?.top ?? Infinity;
      const region = left.filter((f) => f !== current.fragment && f.y >= current.top && f.y < bottom);
      const block = blocksMatch ? blocks[i] : undefined;
      const answerY = block?.[0]?.y;
      drafts.push({
        number: current.number,
        pageNumber: page.pageNumber,
        ...readLeft(leftLines(region)),
        answerBlockFound: block !== undefined,
        answerBlockOutsideRegion: answerY !== undefined && (answerY < current.top || answerY >= bottom),
        ...(block === undefined ? EMPTY_RIGHT : readRight(block)),
      });
    });
  }

  const bookIssues: BookIssue[] = [];
  const subject = subjectFromHeaders(headers) ?? subjectFromFileName(hint.fileName);
  if (subject === null) bookIssues.push({ kind: 'subject-unknown' });
  if (drafts.length === 0) {
    bookIssues.push({ kind: 'no-questions' });
  } else {
    for (const number of sequence.finish()) bookIssues.push({ kind: 'missing-number', number });
    const seen = new Set<number>();
    const reported = new Set<number>();
    for (const draft of drafts) {
      if (seen.has(draft.number) && !reported.has(draft.number)) {
        bookIssues.push({ kind: 'duplicate-number', number: draft.number });
        reported.add(draft.number);
      }
      seen.add(draft.number);
    }
  }

  return { subject, drafts: [...drafts].sort((a, b) => a.number - b.number), bookIssues, pageChecks };
}

/** 「正答：」の数が合わなかったページの調査用の情報（数と字の種類だけ。教材の文は入れない） */
function checkAnswerPage(
  pageNumber: number,
  accepted: readonly AcceptedNumber[],
  rightLines: readonly TextLine[],
  answerLines: number,
  leftLines: readonly TextLine[],
): AnswerPageCheck {
  const withChar = rightLines.filter(containsWord('答'));
  const firstWithChar = withChar[0];
  let answerCharShape: string | null = null;
  if (firstWithChar !== undefined) {
    const chars = [...firstWithChar.text];
    const at = chars.indexOf('答');
    // 「答」が互換の字などで元の文に無ければ、行の先頭から
    const from = at < 0 ? 0 : Math.max(0, at - 4);
    answerCharShape = textShape(chars.slice(from, from + 8).join(''), 8);
  }
  return {
    pageNumber,
    questions: accepted.length,
    answerLines,
    rightLines: rightLines.length,
    rightWithWord: rightLines.filter(containsWord('正答')).length,
    rightWithChar: withChar.length,
    leftWithWord: leftLines.filter(containsWord('正答')).length,
    topShapes: accepted.map((current) => {
      const top = rightLines.find((line) => line.y >= current.top);
      return top === undefined ? '' : textShape(top.text, SHAPE_LENGTH);
    }),
    answerCharShape,
  };
}
