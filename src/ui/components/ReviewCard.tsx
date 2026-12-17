import { Link } from 'react-router';
import { NOTEBOOK_TAB_NAMES, type NotebookTab } from '../format/notebook';
import { FORWARD } from '../navigation';

const ROWS: readonly NotebookTab[] = ['mistakes', 'bookmarks'];

/**
 * ホームの「今日の復習」（design.md 5.3 S1）。間違いノートとブックマークの数。行ごとに S8 のそのタブを開く。
 * （第3段階で、復習の日が来た問題をここに足す）
 */
export function ReviewCard({ counts }: { counts: Readonly<Record<NotebookTab, number>> }) {
  return (
    <section className="section" aria-labelledby="home-review-title">
      <h2 id="home-review-title" className="section__title">
        今日の復習
      </h2>
      <ul className="card review-card">
        {ROWS.map((tab) => (
          <li key={tab}>
            <Link to={`/notebook?tab=${tab}`} state={FORWARD} className="review-card__row">
              <span className="review-card__name">{NOTEBOOK_TAB_NAMES[tab]}</span>
              <span className="review-card__count">{counts[tab]}問</span>
              <span className="subject-card__chevron" aria-hidden="true">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
