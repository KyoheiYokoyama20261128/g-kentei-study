import { Link } from 'react-router';
import type { StudyCalendar } from '../../domain/learning/StudyCalendar';
import { streakText } from '../format/calendar';
import { FORWARD } from '../navigation';

/** ホームの学習カレンダーのカード（design.md 5.3 S1。PR 19）。続いた日数と今日の数。カード全体が S13 へのリンク */
export function CalendarCard({ calendar }: { calendar: StudyCalendar }) {
  return (
    <Link to="/calendar" state={FORWARD} className="card nav-card">
      <span className="nav-card__text">
        <span className="nav-card__title">学習カレンダー</span>
        <span className="nav-card__detail">{streakText(calendar)}</span>
      </span>
      <span className="subject-card__chevron" aria-hidden="true">
        ›
      </span>
    </Link>
  );
}
