import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { SUBJECT_CODES } from '../../domain/question/SubjectCode';
import { GearIcon } from '../components/icons';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { SubjectCard } from '../components/SubjectCard';
import { importedNotice } from '../format/textbookSummary';
import { useTextbooks } from '../hooks/useTextbooks';
import { FORWARD, type NavState } from '../navigation';

/**
 * S1 ホーム（design.md 5.3）。いまは教材が無いときの案内と、科目ごとの問題の数。
 * 「続きから」・すぐに解く・進み具合と正答率は PR 8・9 で足す
 */
export function HomePage() {
  const state = useTextbooks();
  const location = useLocation();
  const navigate = useNavigate();
  const navState = location.state as NavState | null;
  // 保存した数は履歴の state で受け取り、画面の state に移してから履歴からは消す（戻る・再読み込みでまた出ないように）
  const [imported] = useState(() => navState?.imported);
  useEffect(() => {
    if (navState?.imported === undefined) return;
    void navigate(location.pathname, { replace: true, state: { ...navState, imported: undefined } satisfies NavState });
  }, [navState, location.pathname, navigate]);

  return (
    <div className="page">
      <PageHeader
        title="G検定 学習"
        action={
          <Link to="/settings" state={FORWARD} className="header-button header-button--icon" aria-label="設定">
            <GearIcon />
          </Link>
        }
      />
      <main className="page__content">
        {imported !== undefined && (
          <p className="notice" role="status">
            {importedNotice(imported)}
          </p>
        )}
        {state.status === 'loading' && <div aria-busy="true" />}
        {state.status === 'error' && <LoadError error={state.error} />}
        {state.status === 'ready' && state.data.length === 0 && (
          <section className="empty-state" aria-labelledby="home-empty-title">
            <h2 id="home-empty-title" className="empty-state__title">
              教材がまだありません
            </h2>
            <p>まず教材の PDF を取り込みます。解析はこの端末の中だけで行います。</p>
            <Link to="/import" state={FORWARD} className="button button--primary">
              教材を取り込む
            </Link>
          </section>
        )}
        {state.status === 'ready' && state.data.length > 0 && (
          <section className="section" aria-labelledby="home-subjects-title">
            <h2 id="home-subjects-title" className="section__title">
              科目
            </h2>
            <ul className="card-list">
              {SUBJECT_CODES.map((subject) => (
                <li key={subject}>
                  <SubjectCard subject={subject} textbook={state.data.find((t) => t.subject === subject)} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
