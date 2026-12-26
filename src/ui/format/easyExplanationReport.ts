import type {
  EasyExplanationFileReport,
  EasyFileIssue,
  EasyItemProblem,
  EasyItemProblemKind,
} from '../../domain/question/easyExplanationFile';

/**
 * やさしい解説ファイルの検証の結果の文言（design.md 4.9）。取り込みの画面（S6）と `npm run check:pack` で同じものを使う。
 * **教材の文は入れない**: 問題 ID（無ければ何件目か）・項目の名前・問題点の種類だけで書く（CLAUDE.md）
 */

export function easyIssueText(issue: EasyFileIssue): string {
  switch (issue.kind) {
    case 'not-json':
      return 'JSON として読めませんでした';
    case 'not-object':
    case 'format':
      return 'やさしい解説ファイルではありません（format が違います）';
    case 'newer-version':
      return `新しい版（${issue.version}）のやさしい解説ファイルです。アプリを再読み込みして新しくしてから、もう一度選んでください`;
    case 'version':
      return '形式の版（schemaVersion）が正しくありません';
    case 'file-id':
      return 'fileId が UUID の形ではありません';
    case 'title':
      return '名前（title）が空です';
    case 'created-at':
      return '作った日時（createdAt）が読めません';
    case 'no-items':
      return 'やさしい解説（items）がありません';
  }
}

const PROBLEM_TEXT: Readonly<Record<Exclude<EasyItemProblemKind, 'invalid-field'>, string>> = {
  'not-object': '形が正しくありません',
  'id-format': '問題 ID（questionId）の形が正しくありません',
  'duplicate-id': '同じ問題のやさしい解説が2つあります',
  'other-certification': 'いま選んでいる資格と違う資格の問題です。ホームの［資格］で切り替えてから選んでください',
  'correct-key-mismatch': '取り込み済みの問題と正答の記号（correctKey）が違います',
};

function problemText(problem: EasyItemProblem): string {
  return problem.kind === 'invalid-field' ? `項目が正しくありません（${problem.field ?? '?'}）` : PROBLEM_TEXT[problem.kind];
}

/** 不合格の件ごとの1行（ファイルの順。例「GK01-0003 項目が正しくありません（body）」「5件目 問題 ID の…」） */
export function easyProblemLines(report: Pick<EasyExplanationFileReport, 'problems'>): string[] {
  return [...report.problems]
    .sort((a, b) => a.index - b.index)
    .map((problem) => `${problem.id ?? `${problem.index + 1}件目`} ${problemText(problem)}`);
}

/** 「20件中20件」（分母はファイルにある件数、分子は合格した件数） */
export function easyCountText(report: Pick<EasyExplanationFileReport, 'totalCount' | 'explanations'>): string {
  return `${report.totalCount}件中${report.explanations.length}件`;
}

/** 設定の画面の「やさしい解説 20問ぶん」 */
export function easyStoredText(count: number): string {
  return `やさしい解説 ${count}問ぶん`;
}
