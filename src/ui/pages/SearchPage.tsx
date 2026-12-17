import { useDeferredValue, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { SEARCH_DISPLAY_LIMIT, SEARCH_MIN_LENGTH } from '../../config/search';
import { isSearchable } from '../../domain/question/QuestionSearch';
import { BottomActionBar } from '../components/BottomActionBar';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { QuestionMeta } from '../components/QuestionMeta';
import { StartQuizConfirm } from '../components/StartQuizConfirm';
import { errorMessage } from '../format/errorMessage';
import { SEARCH_HINT, SEARCH_NONE, searchCountText, searchFieldLabel, searchSnippet, searchStartLabel } from '../format/search';
import { useLoad } from '../hooks/useLoad';
import { useStartQuiz } from '../hooks/useStartQuiz';
import { FORWARD, type NavState } from '../navigation';
import { useServices } from '../ServiceContext';

/**
 * S14 問題の検索（PR 24。design.md 5.3）。端末の中の問題だけを探す（外には送らない）。
 * 語は URL（`?q=`）に入れ、問題の詳細から戻ったときに同じ結果に戻る（履歴は増やさない）。語は保存しない
 */
export function SearchPage() {
  const { quiz } = useServices();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  // 日本語の変換中に URL の書き換えで入力が乱れないよう、入力はこの画面で持ち、URL には後から写す
  const [text, setText] = useState(() => params.get('q') ?? '');
  const query = useDeferredValue(text);
  useEffect(() => {
    if ((params.get('q') ?? '') === query) return;
    setParams(query === '' ? {} : { q: query }, { replace: true, state: location.state as NavState | null });
  }, [query, params, setParams, location.state]);

  const state = useLoad(
    () => quiz.search(query),
    (listener) => quiz.subscribe(listener),
    [quiz, query],
  );
  const startQuiz = useStartQuiz();
  const hits = state.status === 'ready' ? state.data : [];

  return (
    <div className={`page${hits.length > 0 ? ' page--with-bar' : ''}`}>
      <PageHeader title="問題を探す" back={{ parent: '/', label: 'ホーム' }} />
      <main className="page__content">
        <form className="search-form" role="search" onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="search-input" className="search-form__label">
            探す語
          </label>
          <input
            id="search-input"
            className="search-form__input"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            value={text}
            // 語が無いときだけ、開いてすぐに打てるようにする
            autoFocus={text === ''}
            onChange={(e) => setText(e.target.value)}
          />
          <p className="search-form__hint">{SEARCH_HINT}</p>
        </form>
        {state.status === 'error' && <LoadError error={state.error} />}
        {state.status === 'ready' && isSearchable(query, SEARCH_MIN_LENGTH) && (
          <section className="section" aria-labelledby="search-results-title" aria-busy={query !== text}>
            <h2 id="search-results-title" className="section__title" aria-live="polite">
              {hits.length === 0 ? '検索の結果' : `検索の結果 ${searchCountText(hits.length)}`}
            </h2>
            {hits.length === 0 ? (
              <p className="search-none">{SEARCH_NONE}</p>
            ) : (
              <ul className="card-list" aria-label="検索の結果">
                {hits.slice(0, SEARCH_DISPLAY_LIMIT).map(({ question, match }) => {
                  const snippet = searchSnippet(match);
                  return (
                    <li key={question.id}>
                      <Link to={`/questions/${question.id}`} state={FORWARD} className="card search-hit">
                        <span className="search-hit__id">{question.id}</span>
                        <QuestionMeta question={question} />
                        <span className="search-hit__snippet">
                          <span className="search-hit__field">{searchFieldLabel(match)}</span>
                          {snippet.before}
                          <mark className="search-hit__mark">{snippet.hit}</mark>
                          {snippet.after}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            {startQuiz.error !== null && (
              <p className="form-error form-error--block" role="alert">
                {errorMessage(startQuiz.error)}
              </p>
            )}
          </section>
        )}
      </main>
      {hits.length > 0 && (
        <BottomActionBar>
          <button type="button" className="button button--primary" disabled={startQuiz.pending} onClick={() => void startQuiz.beginSearch(query)}>
            {searchStartLabel(hits.length)}
          </button>
        </BottomActionBar>
      )}
      <StartQuizConfirm {...startQuiz.confirm} />
    </div>
  );
}
