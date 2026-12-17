import { CHOICE_KEYS, type ChoiceKey } from '../question/ChoiceKey';
import { DIFFICULTIES } from '../question/Difficulty';
import { Question } from '../question/Question';
import type { SubjectCode } from '../question/SubjectCode';
import { ValidationError } from '../shared/errors';
import type { BookIssue, QuestionProblem, QuestionProblemKind, ReportNote } from './importIssues';
import type { ParsedTextbook, QuestionDraft } from './TextbookParser';
import {
  EXPECTED_DIFFICULTY_COUNTS,
  EXPECTED_MAJOR_CATEGORY_COUNT,
  QUESTIONS_PER_BOOK,
  QUESTIONS_PER_MAJOR_CATEGORY,
} from './textbookFormat';

/** 取り込みの検証の結果（design.md 2.3・4.4） */
export interface TextbookReport {
  readonly subject: SubjectCode;
  /** 「150問中148問」の分母（要件の形式） */
  readonly expectedCount: typeof QUESTIONS_PER_BOOK;
  /** 番号が見つかった問題の数（重複は1つに数える） */
  readonly foundCount: number;
  /** 合格した問題（番号の順）。保存するのはこれだけ */
  readonly questions: readonly Question[];
  /** 不合格の問題の番号と理由（1問に複数あり得る）。教材の文は入れない */
  readonly problems: readonly QuestionProblem[];
  readonly bookIssues: readonly BookIssue[];
  /** 参考（保存は止めない） */
  readonly notes: readonly ReportNote[];
  /** 150問すべて合格で、冊の問題点が無い */
  isComplete(): boolean;
  /** 不合格だった問題の番号（番号の順・重複なし） */
  failedNumbers(): number[];
  /** 保存できる問題が1問以上ある（0問なら保存できない。design.md 4.5） */
  canSave(): boolean;
}

function hasAllKeysInOrder(items: readonly { key: ChoiceKey; text: string }[]): boolean {
  return items.length === CHOICE_KEYS.length && items.every((item, i) => item.key === CHOICE_KEYS[i] && item.text.trim() !== '');
}

/** 1問の下書きの問題点（無ければ空） */
function problemsOf(draft: QuestionDraft): QuestionProblemKind[] {
  const kinds: QuestionProblemKind[] = [];
  if (draft.category === null) kinds.push('category-unreadable');
  if (draft.stem === null) kinds.push('stem-missing');
  if (!hasAllKeysInOrder(draft.choices)) kinds.push('choice-count');
  if (!draft.answerBlockFound) {
    // 右側を当てられなかった（そのページの「正答：」の数が合わない）ので、右側の欄は調べない
    kinds.push('answer-block-count');
    return kinds;
  }
  if (!hasAllKeysInOrder(draft.explanations)) kinds.push('explanation-count');
  if (draft.overallExplanation === null) kinds.push('overall-missing');
  if (draft.answerKey === null) kinds.push('answer-missing');
  const marked = draft.explanations.filter((e) => e.mark === 'correct');
  if (marked.length !== 1) kinds.push('correct-mark-count');
  else if (draft.answerKey !== null && marked[0]?.key !== draft.answerKey) kinds.push('answer-mismatch');
  return kinds;
}

function questionFrom(draft: QuestionDraft, subject: SubjectCode): Question {
  const category = draft.category!;
  return Question.create({
    subject,
    number: draft.number,
    majorCategory: category.major,
    minorCategory: category.minor,
    difficulty: category.difficulty,
    stem: draft.stem!,
    choices: draft.choices.map((choice, i) => ({
      key: choice.key,
      text: choice.text,
      explanation: draft.explanations[i]?.text ?? '',
    })),
    correctKey: draft.answerKey!,
    overallExplanation: draft.overallExplanation!,
    syllabusNote: draft.syllabusNote,
    reference: null,
    source: 'textbook',
  });
}

/** 参考: 難易度の内訳・大分類の数（150問すべて合格したときだけ見る。欠けていれば内訳が違うのは当然なので） */
function distributionNotes(questions: readonly Question[]): ReportNote[] {
  if (questions.length !== QUESTIONS_PER_BOOK) return [];
  const notes: ReportNote[] = [];
  const byDifficulty = DIFFICULTIES.map((d) => questions.filter((q) => q.difficulty === d).length);
  if (DIFFICULTIES.some((d, i) => byDifficulty[i] !== EXPECTED_DIFFICULTY_COUNTS[d])) notes.push({ kind: 'difficulty-distribution' });
  const byMajor = new Map<string, number>();
  for (const q of questions) byMajor.set(q.majorCategory, (byMajor.get(q.majorCategory) ?? 0) + 1);
  if (byMajor.size !== EXPECTED_MAJOR_CATEGORY_COUNT || [...byMajor.values()].some((n) => n !== QUESTIONS_PER_MAJOR_CATEGORY)) {
    notes.push({ kind: 'category-distribution' });
  }
  return notes;
}

/**
 * 下書きを検証し、合格した問題と問題点を返す（design.md 4.4）。
 * subject は見つけた科目か、画面で選び直したもの（科目が決まったので subject-unknown は外す）
 */
export function validateTextbook(parsed: ParsedTextbook, subject: SubjectCode): TextbookReport {
  const bookIssues: BookIssue[] = parsed.bookIssues.filter((issue) => issue.kind !== 'subject-unknown');
  const numbers = parsed.drafts.map((d) => d.number);
  const duplicated = new Set(numbers.filter((n, i) => numbers.indexOf(n) !== i));
  const foundCount = new Set(numbers).size;
  if (parsed.drafts.length > 0 && foundCount !== QUESTIONS_PER_BOOK) bookIssues.push({ kind: 'count-mismatch', found: foundCount });

  const questions: Question[] = [];
  const problems: QuestionProblem[] = [];
  const notes: ReportNote[] = [];
  for (const draft of parsed.drafts) {
    const kinds = problemsOf(draft);
    // 同じ番号が2回出たら、どちらが正しいか分からないので両方とも保存しない
    if (duplicated.has(draft.number)) kinds.push('duplicate-number');
    if (draft.answerBlockFound && draft.answerBlockOutsideRegion) notes.push({ kind: 'answer-block-position', number: draft.number });
    if (kinds.length === 0) {
      try {
        questions.push(questionFrom(draft, subject));
      } catch (error) {
        // 上の確かめで足りない形（空の分類など）。問題点として出し、取り込み全体は止めない
        if (!(error instanceof ValidationError)) throw error;
        kinds.push('invalid-question');
      }
    }
    for (const kind of kinds) problems.push({ number: draft.number, kind });
    if (kinds.length === 0 && draft.syllabusNote === null) notes.push({ kind: 'syllabus-missing', number: draft.number });
  }
  notes.push(...distributionNotes(questions));

  return {
    subject,
    expectedCount: QUESTIONS_PER_BOOK,
    foundCount,
    questions,
    problems,
    bookIssues,
    notes,
    isComplete: () => questions.length === QUESTIONS_PER_BOOK && problems.length === 0 && bookIssues.length === 0,
    failedNumbers: () => [...new Set(problems.map((p) => p.number))].sort((a, b) => a - b),
    canSave: () => questions.length > 0,
  };
}
