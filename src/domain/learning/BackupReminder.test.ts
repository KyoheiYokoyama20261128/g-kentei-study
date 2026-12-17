import { describe, expect, it } from 'vitest';
import { LocalDate } from '../shared/LocalDate';
import { backupReminder, type BackupReminderInput } from './BackupReminder';

// テストは TZ=Asia/Tokyo で動く。日時は日本時間で書く
const at = (text: string) => new Date(`${text}+09:00`);
const input = (change: Partial<BackupReminderInput>): BackupReminderInput => ({
  lastBackupAt: null,
  firstAnsweredAt: at('2026-12-01T10:00:00'),
  latestAnsweredAt: at('2026-12-10T10:00:00'),
  today: LocalDate.of(2026, 12, 10),
  afterDays: 7,
  ...change,
});

describe('backupReminder', () => {
  it('回答が無ければ知らせない', () => {
    expect(backupReminder(input({ firstAnsweredAt: null, latestAnsweredAt: null }))).toBeNull();
  });

  it('一度も書き出していなければ、最初に答えた日から7日で知らせる', () => {
    expect(backupReminder(input({ today: LocalDate.of(2026, 12, 7) }))).toBeNull();
    expect(backupReminder(input({ today: LocalDate.of(2026, 12, 8) }))).toEqual({ kind: 'never', days: 7 });
  });

  it('書き出した日から7日で知らせる（日付は端末ローカルで数える）', () => {
    const lastBackupAt = at('2026-12-03T23:30:00');
    expect(backupReminder(input({ lastBackupAt, today: LocalDate.of(2026, 12, 9) }))).toBeNull();
    expect(backupReminder(input({ lastBackupAt, today: LocalDate.of(2026, 12, 10) }))).toEqual({ kind: 'stale', days: 7 });
  });

  it('書き出した後に答えていなければ知らせない（書き出したものに全部入っている）', () => {
    const lastBackupAt = at('2026-12-10T10:00:00');
    expect(backupReminder(input({ lastBackupAt, today: LocalDate.of(2026, 12, 30) }))).toBeNull();
    expect(backupReminder(input({ lastBackupAt, latestAnsweredAt: at('2026-12-10T10:00:01'), today: LocalDate.of(2026, 12, 30) }))).toEqual({
      kind: 'stale',
      days: 20,
    });
  });
});
