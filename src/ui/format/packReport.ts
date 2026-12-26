import { CERTIFICATIONS } from '../../config/certifications';
import type { PackIssue, PackProblem, PackProblemKind, QuestionPackReport } from '../../domain/question/questionPack';

/**
 * 追加問題ファイルの検証の結果の文言（design.md 4.8）。取り込みの画面（S6）と `npm run check:pack` で同じものを使う。
 * **教材の文は入れない**: 問題の ID（無ければ何問目か）・項目の名前・問題点の種類だけで書く（CLAUDE.md）
 */

/** ファイルの問題点の文 */
export function packIssueText(issue: PackIssue): string {
  switch (issue.kind) {
    case 'not-json':
      return 'JSON として読めませんでした';
    case 'not-object':
    case 'format':
      return '追加問題ファイルではありません（format が違います）';
    case 'newer-version':
      return `新しい版（${issue.version}）の追加問題ファイルです。アプリを再読み込みして新しくしてから、もう一度選んでください`;
    case 'version':
      return '形式の版（schemaVersion）が正しくありません';
    case 'pack-id':
      return 'packId が UUID の形ではありません';
    case 'code':
      return '記号（code）が「T か S と数字」（T1・S1 など）の形ではありません';
    case 'title':
      return '名前（title）が空です';
    case 'created-at':
      return '作った日時（createdAt）が読めません';
    case 'no-questions':
      return '問題（questions）がありません';
    case 'code-in-use':
      return `記号 ${issue.code} は取り込み済みのほかのファイルが使っています。別の記号で作り直してください`;
    case 'code-changed':
      return `このファイルは記号 ${issue.code} で取り込み済みです。同じ記号で作り直してください`;
    case 'other-certification':
      return `${CERTIFICATIONS[issue.certification].name}の追加問題ファイルです。ホームの［資格］で切り替えてから選んでください`;
  }
}

const PROBLEM_TEXT: Readonly<Record<Exclude<PackProblemKind, 'invalid-field'>, string>> = {
  'not-object': '問題の形が正しくありません',
  'id-format': 'ID が「記号-4桁の番号」（T1-0001 など）の形ではありません',
  'textbook-id': '教材の問題の ID の形（GK01-0001 など）は使えません',
  'id-code': 'ID がファイルの記号で始まっていません',
  'duplicate-id': '同じ ID の問題が2つあります',
};

function problemText(problem: PackProblem): string {
  return problem.kind === 'invalid-field' ? `項目が正しくありません（${problem.field ?? '?'}）` : PROBLEM_TEXT[problem.kind];
}

/** 不合格の問題ごとの1行（ファイルの順。例「T1-0003 項目が正しくありません（stem）」「5問目 ID が…」） */
export function packProblemLines(report: Pick<QuestionPackReport, 'problems'>): string[] {
  return [...report.problems]
    .sort((a, b) => a.index - b.index)
    .map((problem) => `${problem.id ?? `${problem.index + 1}問目`} ${problemText(problem)}`);
}

/** 「12問中12問」（分母はファイルにある問題の数、分子は合格した問題の数） */
export function packCountText(report: Pick<QuestionPackReport, 'totalCount' | 'questions'>): string {
  return `${report.totalCount}問中${report.questions.length}問`;
}

/** 追加問題ファイルの見出し（「T1 架空の教科書 第1〜3章」。記号か名前が読めなければ null） */
export function packTitle(report: Pick<QuestionPackReport, 'code' | 'title'>): string | null {
  return report.code !== null && report.title !== null ? `${report.code} ${report.title}` : null;
}
