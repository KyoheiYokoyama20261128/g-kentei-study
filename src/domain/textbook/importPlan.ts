import type { SubjectCode } from '../question/SubjectCode';
import { Textbook } from '../question/Textbook';
import type { TextbookReport } from './TextbookValidator';

/**
 * 検証の結果から、保存する冊の情報を作る（design.md 2.2・4.5）。
 * problemCount は「150問のうち今回保存しなかった問題の数」（不合格・欠番・重複。0 なら全問合格）
 */
export function textbookFromReport(report: TextbookReport, fileName: string, importedAt: Date): Textbook {
  return Textbook.create({
    subject: report.subject,
    questionCount: report.questions.length,
    importedAt,
    fileName,
    problemCount: Math.max(0, report.expectedCount - report.questions.length),
  });
}

/** 2冊以上ある科目（同じ科目の冊を2つ選んだ。どちらを使うか選んでもらう。design.md 4.5）。並び順は最初に出た順 */
export function duplicateSubjects(subjects: readonly SubjectCode[]): SubjectCode[] {
  return [...new Set(subjects.filter((s, i) => subjects.indexOf(s) !== i))];
}
