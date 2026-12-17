import type { Textbook } from '../../domain/question/Textbook';
import { savedCountText } from './importReport';

/** 科目の一覧の問題の数（全問合格なら「150問」、読めなかった問題があれば「148 / 150問」。design.md 4.5） */
export function textbookCountText(textbook: Pick<Textbook, 'questionCount' | 'problemCount'>): string {
  return textbook.problemCount === 0
    ? `${textbook.questionCount}問`
    : `${textbook.questionCount} / ${textbook.questionCount + textbook.problemCount}問`;
}

/** 取り込んだ日（端末の日付で「12/16 取り込み」） */
export function importedAtText(importedAt: Date): string {
  return `${importedAt.getMonth() + 1}/${importedAt.getDate()} 取り込み`;
}

/** 保存した後のホームの知らせ（「2冊・298問を保存しました」「追加1件・12問を保存しました」） */
export function importedNotice(imported: { textbooks: number; packs: number; questions: number }): string {
  return `${savedCountText(imported)}を保存しました`;
}
