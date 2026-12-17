import { LocalDate } from '../shared/LocalDate';

/**
 * バックアップの知らせ（design.md 2.4・5.3 S1。PR 18）。端末の保存領域が消えると学習記録が戻らないので、
 * 書き出してから日があいたらホームで知らせる
 */
export type BackupReminder =
  | {
      /** 一度も書き出していない。days は最初に答えた日からの日数 */
      readonly kind: 'never';
      readonly days: number;
    }
  | {
      /** 前に書き出した。days は書き出した日からの日数 */
      readonly kind: 'stale';
      readonly days: number;
    };

export interface BackupReminderInput {
  /** 最後に書き出した日時（無ければ null） */
  readonly lastBackupAt: Date | null;
  /** いちばん古い回答・いちばん新しい回答の日時（回答が無ければ null） */
  readonly firstAnsweredAt: Date | null;
  readonly latestAnsweredAt: Date | null;
  /** 今日（端末ローカルの日付） */
  readonly today: LocalDate;
  /** 何日あいたら知らせるか（src/config/backup.ts） */
  readonly afterDays: number;
}

/**
 * 知らせるか。回答が無い・書き出した後に答えていない（書き出したものに全部入っている）・
 * 書き出した日（一度も無ければ最初に答えた日）から afterDays 日たっていないなら null
 */
export function backupReminder(input: BackupReminderInput): BackupReminder | null {
  const { lastBackupAt, firstAnsweredAt, latestAnsweredAt, today, afterDays } = input;
  if (firstAnsweredAt === null || latestAnsweredAt === null) return null;
  if (lastBackupAt !== null && latestAnsweredAt.getTime() <= lastBackupAt.getTime()) return null;
  const since = lastBackupAt ?? firstAnsweredAt;
  const days = LocalDate.fromDate(since).daysBetween(today);
  if (days < afterDays) return null;
  return { kind: lastBackupAt === null ? 'never' : 'stale', days };
}
