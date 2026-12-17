import type { BackupSummary } from '../../application/backup/BackupService';
import type { BackupSaveResult } from '../../infrastructure/backup/BackupFileGateway';

/** 設定（S7）のバックアップの表示用の文言（design.md 5.3 S7） */

const pad2 = (n: number) => String(n).padStart(2, '0');

/** 「回答 120件・ブックマーク 5件」 */
export function backupContentText(summary: Pick<BackupSummary, 'answerCount' | 'bookmarkCount'>): string {
  return `回答 ${summary.answerCount}件・ブックマーク ${summary.bookmarkCount}件`;
}

/** 書き出した後の知らせ（共有シートを閉じたときは出さない） */
export function exportedNotice(result: BackupSaveResult, fileName: string, summary: BackupSummary): string | null {
  if (result === 'cancelled') return null;
  const done = result === 'shared' ? '書き出しました' : 'ダウンロードしました';
  return `「${fileName}」を${done}（${backupContentText(summary)}）`;
}

/** 読み込む前の確認ダイアログの文 */
export function restoreConfirmMessage(fileName: string, summary: BackupSummary): string {
  const when = dateTimeText(summary.exportedAt);
  return `今の学習の記録（回答・ブックマーク）と設定は消え、「${fileName}」の内容に置き換わります。このファイルは ${when} に書き出したもので、${backupContentText(summary)}です。`;
}

/** 読み込んだ後の知らせ */
export function restoredNotice(summary: BackupSummary): string {
  return `バックアップを読み込みました（${backupContentText(summary)}）`;
}

/** 端末ローカルの「2026/12/17 21:05」 */
function dateTimeText(at: Date): string {
  return `${at.getFullYear()}/${at.getMonth() + 1}/${at.getDate()} ${pad2(at.getHours())}:${pad2(at.getMinutes())}`;
}

/** 設定のバックアップの欄の「前回の書き出し: 2026/12/17 21:05」（PR 18） */
export function lastBackupText(lastBackupAt: Date | null): string {
  return lastBackupAt === null ? '前回の書き出し: まだありません' : `前回の書き出し: ${dateTimeText(lastBackupAt)}`;
}
