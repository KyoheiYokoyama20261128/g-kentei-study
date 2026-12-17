import { Link } from 'react-router';
import type { BackupReminder } from '../../domain/learning/BackupReminder';
import { backupReminderText } from '../format/home';
import { FORWARD } from '../navigation';

/** ホームのバックアップの知らせ（design.md 5.3 S1。PR 18）。カード全体が設定（S7）へのリンク */
export function BackupReminderCard({ reminder }: { reminder: BackupReminder }) {
  return (
    <Link to="/settings" state={FORWARD} className="card nav-card backup-reminder">
      <span className="nav-card__text">
        <span className="nav-card__detail backup-reminder__text">{backupReminderText(reminder)}</span>
      </span>
      <span className="subject-card__chevron" aria-hidden="true">
        ›
      </span>
    </Link>
  );
}
