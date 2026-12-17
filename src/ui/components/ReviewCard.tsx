import { Link } from 'react-router';
import { NOTEBOOK_TABS, REVIEW_ROW_NAMES, type NotebookTab } from '../format/notebook';
import { FORWARD } from '../navigation';

/**
 * ホームの「今日の復習」（design.md 5.3 S1）。復習の日が来た問題・間違いノート・ブックマークの数。
 * 行ごとに S8 のそのタブを開く
 */
export function ReviewCard({ counts }: { counts: Readonly<Record<NotebookTab, number>> }) {
  return (
    <section className="section" aria-labelledby="home-review-title">
      <h2 id="home-review-title" className="section__title">
        今日の復習
      </h2>
      <ul className="card review-card">
        {NOTEBOOK_TABS.map((tab) => (
          <li key={tab}>
            <Link to={`/notebook?tab=${tab}`} state={FORWARD} className="review-card__row">
              <span className="review-card__name">{REVIEW_ROW_NAMES[tab]}</span>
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
