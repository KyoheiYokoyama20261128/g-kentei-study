import { Link } from 'react-router';
import { FORWARD } from '../navigation';

/** ホームの学習診断のカード（design.md 5.3 S1。カード全体が S12 へのリンク） */
export function StatsCard() {
  return (
    <Link to="/stats" state={FORWARD} className="card nav-card">
      <span className="nav-card__text">
        <span className="nav-card__title">学習診断</span>
        <span className="nav-card__detail">科目・分野ごとの正答率と、次にやるべき分野</span>
      </span>
      <span className="subject-card__chevron" aria-hidden="true">
        ›
      </span>
    </Link>
  );
}
