import type { BookIssue, QuestionProblemKind, ReportNote } from '../../domain/textbook/importIssues';
import {
  EXPECTED_DIFFICULTY_COUNTS,
  EXPECTED_MAJOR_CATEGORY_COUNT,
  QUESTIONS_PER_MAJOR_CATEGORY,
} from '../../domain/textbook/textbookFormat';
import type { AnswerPageCheck } from '../../domain/textbook/TextbookParser';
import type { TextbookReport } from '../../domain/textbook/TextbookValidator';

/**
 * 取り込みの結果の文言（design.md 4.4・4.5）。
 * **教材の文は入れない**: 問題の番号と、問題点の種類だけで書く（スクリーンショットで相談しても教材が写らない。CLAUDE.md）
 */

/** 一覧に並べる番号の数の上限（それより多ければ「ほか n問」） */
export const NUMBER_LIST_LIMIT = 10;

/** 問題の番号（教材の4桁の形。例 42 → '0042'） */
export function formatNumber(number: number): string {
  return String(number).padStart(4, '0');
}

/** 番号の並び（例「0003・0050・0107」。多ければ「… ほか12問」） */
export function numberList(numbers: readonly number[], limit = NUMBER_LIST_LIMIT): string {
  const shown = numbers.slice(0, limit).map(formatNumber).join('・');
  return numbers.length > limit ? `${shown} ほか${numbers.length - limit}問` : shown;
}

const PROBLEM_TEXT: Readonly<Record<QuestionProblemKind, string>> = {
  'category-unreadable': '分類（大分類・小分類・難易度）の行が読めません',
  'stem-missing': '問題文が読めません',
  'choice-count': '選択肢がア〜エの4つそろっていません',
  'explanation-count': '肢ごとの解説がア〜エの4つそろっていません',
  'overall-missing': '総合解説が読めません',
  'answer-missing': '「正答：」が読めません',
  'answer-block-count': 'ページの「正答：」の数が問題の数と合いません',
  'correct-mark-count': '【正】の付いた肢がちょうど1つではありません',
  'answer-mismatch': '正答と【正】の肢が違います',
  'duplicate-number': '同じ番号の問題が2つあります',
  'invalid-question': '問題の形が正しくありません',
};

export function questionProblemText(kind: QuestionProblemKind): string {
  return PROBLEM_TEXT[kind];
}

/** 不合格の問題ごとの1行（番号の順。例「0042 肢ごとの解説がア〜エの4つそろっていません」。1問に複数あれば「・」でつなぐ） */
export function problemLines(report: Pick<TextbookReport, 'problems'>): { number: number; text: string }[] {
  const byNumber = new Map<number, QuestionProblemKind[]>();
  for (const { number, kind } of report.problems) {
    const kinds = byNumber.get(number) ?? [];
    if (!kinds.includes(kind)) kinds.push(kind);
    byNumber.set(number, kinds);
  }
  return [...byNumber.entries()]
    .sort(([a], [b]) => a - b)
    .map(([number, kinds]) => ({ number, text: `${formatNumber(number)} ${kinds.map(questionProblemText).join('・')}` }));
}

/** 冊の問題点の行（欠番・重複は番号をまとめて1行に） */
export function bookIssueLines(issues: readonly BookIssue[]): string[] {
  const missing = issues.flatMap((i) => (i.kind === 'missing-number' ? [i.number] : []));
  const duplicated = issues.flatMap((i) => (i.kind === 'duplicate-number' ? [i.number] : []));
  const lines: string[] = [];
  for (const issue of issues) {
    if (issue.kind === 'subject-unknown') lines.push('科目が分かりませんでした');
    else if (issue.kind === 'no-questions') lines.push('教材の PDF として読めませんでした');
    else if (issue.kind === 'count-mismatch') lines.push(`問題が${issue.found}問見つかりました（1冊150問のはず）`);
  }
  if (missing.length > 0) lines.push(`見つからない番号: ${numberList(missing)}`);
  if (duplicated.length > 0) lines.push(`2回出てくる番号: ${numberList(duplicated)}`);
  return lines;
}

/** 参考の行（保存は止めない。番号は種類ごとにまとめる） */
export function noteLines(notes: readonly ReportNote[]): string[] {
  const numbersOf = (kind: 'syllabus-missing' | 'answer-block-position') =>
    notes.flatMap((n) => (n.kind === kind ? [n.number] : []));
  const lines: string[] = [];
  if (notes.some((n) => n.kind === 'difficulty-distribution')) {
    const { basic, standard, advanced } = EXPECTED_DIFFICULTY_COUNTS;
    lines.push(`難易度の内訳が「基礎${basic}・標準${standard}・応用${advanced}」と違います`);
  }
  if (notes.some((n) => n.kind === 'category-distribution')) {
    lines.push(`大分類が「${EXPECTED_MAJOR_CATEGORY_COUNT}つ・各${QUESTIONS_PER_MAJOR_CATEGORY}問」と違います`);
  }
  const syllabus = numbersOf('syllabus-missing');
  if (syllabus.length > 0) lines.push(`「対象：」の行が無い問題: ${numberList(syllabus)}`);
  const position = numbersOf('answer-block-position');
  if (position.length > 0) lines.push(`「正答：」の位置がずれている問題: ${numberList(position)}`);
  return lines;
}

/** 調査用の情報で並べるページの数 */
export const PAGE_CHECK_LIMIT = 3;

/**
 * 「正答：」の数が合わなかったページの調査用の文（1ページに1つ。中の区切りは改行。design.md 4.5）。
 * スクリーンショットで相談するためのもの。**数と字の種類だけ**（字の種類の並びは domain の textShape。教材の文は出さない）
 */
export function pageCheckLines(checks: readonly AnswerPageCheck[], limit = PAGE_CHECK_LIMIT): string[] {
  const lines = checks.slice(0, limit).map((c) =>
    [
      `${c.pageNumber}ページ: 問題${c.questions}・「正答：」${c.answerLines}・右の行${c.rightLines}・「正答」を含む${c.rightWithWord}・「答」を含む${c.rightWithChar}・左の「正答」${c.leftWithWord}`,
      `右の先頭: ${c.topShapes.map((shape) => shape || '（なし）').join(' ／ ')}`,
      `「答」の前後: ${c.answerCharShape ?? '（なし）'}`,
    ].join('\n'),
  );
  if (checks.length > limit) lines.push(`ほか${checks.length - limit}ページ`);
  return lines;
}

/** 冊が保存できないときの一言（番号は見つかったのに1問も読めなかったのか、教材の形でないのか） */
export function unsavableText(report: Pick<TextbookReport, 'foundCount'>): string {
  return report.foundCount > 0 ? `${report.foundCount}問見つかりましたが、正しく読めた問題がありません` : '教材の PDF として読めませんでした';
}

/** 「150問中148問」（分母は1冊の問題の数、分子は合格した問題の数） */
export function countText(report: Pick<TextbookReport, 'expectedCount' | 'questions'>): string {
  return `${report.expectedCount}問中${report.questions.length}問`;
}

/** 保存する数「2冊・追加1件・310問」（冊・追加問題ファイルは 0 なら出さない） */
export function savedCountText(count: SavedCount): string {
  const parts: string[] = [];
  if (count.textbooks > 0) parts.push(`${count.textbooks}冊`);
  if (count.packs > 0) parts.push(`追加${count.packs}件`);
  const explanations = count.explanations ?? 0;
  if (count.textbooks > 0 || count.packs > 0 || explanations === 0) parts.push(`${count.questions}問`);
  if (explanations > 0) parts.push(`やさしい解説${explanations}問ぶん`);
  return parts.join('・');
}

/** 保存する・保存した数（やさしい解説は design.md 4.9。無ければ 0） */
export interface SavedCount {
  readonly textbooks: number;
  readonly packs: number;
  readonly questions: number;
  readonly explanations?: number;
}

/** 保存のボタン「保存する（2冊・298問）」「保存する（2冊・追加1件・310問）」。解析の途中・保存できるものが無いときは、押せない理由 */
export function saveLabel(count: SavedCount, reading = false): string {
  if (reading) return '解析が終わると保存できます';
  if (count.textbooks === 0 && count.packs === 0 && (count.explanations ?? 0) === 0) return '保存できる教材がありません';
  return `保存する（${savedCountText(count)}）`;
}

/** 進み具合「解析中 2 / 6冊（全角の空白）34 / 77ページ」（ページの数が分かるまではページを出さない） */
export function progressText(book: number, books: number, page: number, pages: number): string {
  const head = `解析中 ${book} / ${books}冊`;
  return pages > 0 ? `${head}\u3000${page} / ${pages}ページ` : head;
}
