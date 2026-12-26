import { Link } from 'react-router';
import { FORWARD } from '../navigation';

/** ホームの用語カード（design.md 5.3 S1。やさしい解説の用語があるときだけ。カード全体が S15 へのリンク。PR 34） */
export function TermsCard({ count }: { count: number }) {
  return (
    <Link to="/terms" state={FORWARD} className="card nav-card">
      <span className="nav-card__text">
        <span className="nav-card__title">用語カード</span>
        <span className="nav-card__detail">{`やさしい解説に出てきた ${count}語を見返す`}</span>
      </span>
      <span className="subject-card__chevron" aria-hidden="true">
        ›
      </span>
    </Link>
  );
}
