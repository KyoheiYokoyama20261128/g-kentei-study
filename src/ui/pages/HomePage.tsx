import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { QUICK_START_LIMIT } from '../../config/quiz';
import { SUBJECT_CODES } from '../../domain/question/SubjectCode';
import { quickStartCriteria, quizCriteria } from '../../domain/quiz/QuizCriteria';
import { ContinueCard } from '../components/ContinueCard';
import { GearIcon } from '../components/icons';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { QuickStartCard } from '../components/QuickStartCard';
import { SubjectCard } from '../components/SubjectCard';
import { importedNotice } from '../format/textbookSummary';
import { useLoad } from '../hooks/useLoad';
import { useTextbooks } from '../hooks/useTextbooks';
import { FORWARD, type NavState } from '../navigation';
import { useServices } from '../ServiceContext';

const UNANSWERED = quizCriteria({ subjects: [], difficulties: [], status: 'unanswered', order: 'sequential', limit: null });

/**
 * S1 ホーム（design.md 5.3）。一番上に「続きから」（途中の演習が無ければ「すぐに解く」）、その下に科目ごとの問題の数。
 * 科目の進み具合と正答率・出題条件の画面（［問題を解く］）は PR 9 で足す
 */
export function HomePage() {
  const state = useTextbooks();
  const { quiz } = useServices();
  const quizState = useLoad(
    async () => {
      const [active, unanswered] = await Promise.all([quiz.activeSession(), quiz.countMatching(UNANSWERED)]);
      return { active, quickStart: quickStartCriteria(unanswered, QUICK_START_LIMIT) };
    },
    (listener) => quiz.subscribe(listener),
    [quiz],
  );
  const hasBooks = state.status === 'ready' && state.data.length > 0;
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
        {(state.status === 'loading' || (hasBooks && quizState.status === 'loading')) && <div aria-busy="true" />}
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
        {hasBooks && quizState.status === 'ready' && (
          quizState.data.active !== null ? <ContinueCard session={quizState.data.active} /> : <QuickStartCard criteria={quizState.data.quickStart} />
        )}
        {hasBooks && quizState.status === 'error' && <LoadError error={quizState.error} />}
        {/* 上のカードが後から出て一覧がずれないよう、両方を読み終えてから出す */}
        {state.status === 'ready' && hasBooks && quizState.status !== 'loading' && (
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
