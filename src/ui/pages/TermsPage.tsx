import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { TERM_ROUND_SIZE } from '../../config/terms';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import type { TermDeck } from '../../domain/question/TermDeck';
import { BottomActionBar } from '../components/BottomActionBar';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { termProgressText, termSourceText, termSubjectOptions } from '../format/terms';
import { useLoad } from '../hooks/useLoad';
import { FORWARD } from '../navigation';
import { useServices } from '../ServiceContext';

/**
 * S15 用語カード（design.md 5.3。PR 34）。やさしい解説の用語を1語ずつ出し、意味を思い出してからめくる。
 * 「覚えた」「まだ」は記録しない（この画面を離れると最初から）
 */
export function TermsPage() {
  const { easyExplanations } = useServices();
  const state = useLoad(
    () => easyExplanations.termCards(),
    (listener) => easyExplanations.subscribeTerms(listener),
    [easyExplanations],
  );
  const [subject, setSubject] = useState<SubjectCode | ''>('');
  const [deck, setDeck] = useState<TermDeck | null>(null);
  const [revealed, setRevealed] = useState(false);
  const focusRef = useRef<HTMLHeadingElement & HTMLDivElement>(null);

  // 押したボタンは消えるので、めくったら意味へ、次のカード・終わりの知らせではその見出しへフォーカスを移す
  useEffect(() => {
    if (deck !== null) focusRef.current?.focus();
  }, [deck, revealed]);

  const show = (next: TermDeck | null) => {
    setRevealed(false);
    setDeck(next);
    window.scrollTo(0, 0);
  };
  const cards = state.status === 'ready' ? state.data : [];
  const options = termSubjectOptions(cards);
  // 選んだ科目の用語が無くなったら（別のタブで消したなど）すべてに戻す
  const selected = options.some((o) => o.value === subject) ? subject : '';
  const start = () => show(easyExplanations.startTermDeck(cards, selected === '' ? null : selected));
  const card = deck?.current() ?? null;

  return (
    <div className={`page${cards.length > 0 || deck !== null ? ' page--with-bar' : ''}`}>
      <PageHeader title="用語カード" back={{ parent: '/', label: 'ホーム' }} />
      <main className="page__content">
        {deck === null && state.status === 'loading' && <div aria-busy="true" />}
        {deck === null && state.status === 'error' && <LoadError error={state.error} />}
        {deck === null && state.status === 'ready' && cards.length === 0 && (
          <section className="empty-state" aria-labelledby="terms-empty-title">
            <h2 id="terms-empty-title" className="empty-state__title">
              用語がまだありません
            </h2>
            <p>やさしい解説のファイルを取り込むと、解説に出てきた用語をカードで見返せます。</p>
            <Link to="/import" state={FORWARD} className="button button--primary">
              ファイルを取り込む
            </Link>
          </section>
        )}
        {deck === null && cards.length > 0 && (
          <section className="section" aria-labelledby="terms-range-title">
            <h2 id="terms-range-title" className="section__title">
              見返す用語
            </h2>
            <select className="select" aria-labelledby="terms-range-title" value={selected} onChange={(e) => setSubject(e.target.value as SubjectCode | '')}>
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <p className="term-note">
              {`並び順を混ぜて、${TERM_ROUND_SIZE}語ずつ出します。意味を思い出してからめくってください。「覚えた」「まだ」は学習記録に残りません。`}
            </p>
          </section>
        )}
        {deck !== null && (
          <div className="term-progress">
            <p className="term-progress__text">{termProgressText(deck)}</p>
            <ProgressBar value={deck.rememberedCount()} max={deck.roundCount} />
          </div>
        )}
        {card !== null && (
          <section className="card term-card" aria-labelledby="term-title">
            <h2 id="term-title" ref={revealed ? undefined : focusRef} tabIndex={-1} className="term-card__term">
              {card.term}
            </h2>
            {revealed && (
              <div ref={focusRef} tabIndex={-1} role="group" aria-label="意味" className="term-card__meaning">
                {card.meanings.map((meaning) => (
                  <p key={meaning}>{meaning}</p>
                ))}
                <p className="term-card__source">{termSourceText(card)}</p>
              </div>
            )}
          </section>
        )}
        {deck !== null && card === null && (
          <section className="empty-state" aria-labelledby="terms-done-title">
            <h2 id="terms-done-title" ref={focusRef} tabIndex={-1} className="empty-state__title">
              {`${deck.roundCount}語を見返しました`}
            </h2>
            <p>{deck.restCount() > 0 ? `まだ見ていない用語が ${deck.restCount()}語あります。` : 'この範囲の用語をすべて見返しました。'}</p>
          </section>
        )}
      </main>
      {deck === null && cards.length > 0 && (
        <BottomActionBar>
          <button type="button" className="button button--primary" onClick={start}>
            始める
          </button>
        </BottomActionBar>
      )}
      {deck !== null && (
        <BottomActionBar>
          {card === null ? (
            <>
              <button type="button" className="button button--secondary" onClick={() => show(null)}>
                範囲を選ぶ
              </button>
              {deck.restCount() > 0 && (
                <button type="button" className="button button--primary" onClick={() => show(deck.nextRound())}>
                  続ける
                </button>
              )}
            </>
          ) : revealed ? (
            <>
              <button type="button" className="button button--secondary" onClick={() => show(deck.later())}>
                まだ
              </button>
              <button type="button" className="button button--primary" onClick={() => show(deck.remember())}>
                覚えた
              </button>
            </>
          ) : (
            <button type="button" className="button button--primary" onClick={() => setRevealed(true)}>
              意味を見る
            </button>
          )}
        </BottomActionBar>
      )}
    </div>
  );
}
