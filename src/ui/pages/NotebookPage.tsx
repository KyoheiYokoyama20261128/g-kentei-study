import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { SUBJECT_SHORT_NAMES } from '../../config/subjects';
import type { NotebookEntry } from '../../domain/learning/LearningRecords';
import { SUBJECT_CODES, type SubjectCode } from '../../domain/question/SubjectCode';
import { quizCriteria } from '../../domain/quiz/QuizCriteria';
import type { QuizSession } from '../../domain/quiz/QuizSession';
import { BottomActionBar } from '../components/BottomActionBar';
import { ChoiceChips, SegmentedControl } from '../components/Chips';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { errorMessage } from '../format/errorMessage';
import { countBySubject, lastResult, NOTEBOOK_TAB_NAMES, notebookTabOf, streakText, type NotebookTab } from '../format/notebook';
import { difficultyName, positionText } from '../format/quiz';
import { useLoad } from '../hooks/useLoad';
import { FORWARD, type NavState } from '../navigation';
import { useServices } from '../ServiceContext';

const TABS: readonly NotebookTab[] = ['mistakes', 'bookmarks'];

const EMPTY_TEXTS: Readonly<Record<NotebookTab, { title: string; text: string }>> = {
  mistakes: { title: '間違いノートは空です', text: '間違えた問題がここに入ります。2回続けて正解すると外れます。' },
  bookmarks: { title: 'ブックマークはありません', text: '演習や問題の詳細で ☆ を押すと、ここに入ります。' },
};

/**
 * S8 間違いノート・ブックマーク（design.md 5.3）。2つのタブ（?tab=mistakes|bookmarks）と科目（?subject=GK02）で絞り、
 * 一覧の問題から問題の詳細（S5）へ、［n問を解く］で演習（S3）へ。
 * タブと科目は URL に入れる（問題の詳細から戻ったときに同じ表示に戻る）
 */
export function NotebookPage() {
  const { learning, quiz } = useServices();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const state = useLoad(
    () => learning.notebook(),
    (listener) => learning.subscribe(listener),
    [learning],
  );
  const tab = notebookTabOf(params.get('tab'));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  /** 始めようとしたときの途中の演習（確認ダイアログに出す） */
  const [confirming, setConfirming] = useState<QuizSession | null>(null);

  const show = (next: { tab: NotebookTab; subject: SubjectCode | null }) => {
    // 履歴を増やさずに表示だけ変える（戻れるかどうかの state はそのまま）。
    // 押したラジオボタンが一瞬戻って見えないよう、遷移を待たずに描き直す（flushSync）
    setParams(next.subject === null ? { tab: next.tab } : { tab: next.tab, subject: next.subject }, {
      replace: true,
      state: location.state as NavState | null,
      flushSync: true,
    });
  };

  // 見出しはホームの「今日の復習」に合わせる（どちらのタブかはタブで示す）
  const header = <PageHeader title="復習" back={{ parent: '/', label: 'ホーム' }} />;
  if (state.status !== 'ready') {
    return (
      <div className="page">
        {header}
        <main className="page__content">{state.status === 'error' ? <LoadError error={state.error} /> : <div aria-busy="true" />}</main>
      </div>
    );
  }

  const lists: Readonly<Record<NotebookTab, readonly NotebookEntry[]>> = { mistakes: state.data.mistakes, bookmarks: state.data.bookmarks };
  const entries = lists[tab];
  const counts = countBySubject(entries, SUBJECT_CODES);
  // URL の科目がこのタブに無ければ（外れた・別のタブで選んだ）全科目にする
  const requested = params.get('subject');
  const subject = counts.find((c) => c.subject === requested)?.subject ?? null;
  const shown = subject === null ? entries : entries.filter((e) => e.question.subject === subject);
  const criteria = quizCriteria({
    subjects: subject === null ? [] : [subject],
    difficulties: [],
    status: tab === 'mistakes' ? 'mistakes' : 'bookmarked',
    order: 'sequential',
    limit: null,
  });

  const start = async () => {
    setPending(true);
    setError(null);
    try {
      await quiz.start(criteria);
      // 出題条件（S2）と同じく、演習の画面の「×」でこの画面ではなくホームに戻るよう置き換える
      void navigate('/quiz', { replace: true, state: location.state as NavState | null });
    } catch (e) {
      setError(e);
      setPending(false);
    }
  };

  const begin = async () => {
    setPending(true);
    setError(null);
    try {
      const active = await quiz.activeSession();
      if (active === null) {
        await start();
        return;
      }
      setConfirming(active);
    } catch (e) {
      setError(e);
    }
    setPending(false);
  };

  return (
    <div className={`page${shown.length > 0 ? ' page--with-bar' : ''}`}>
      {header}
      <main className="page__content">
        <SegmentedControl
          legend="表示する一覧"
          name="notebook-tab"
          options={TABS.map((t) => ({ value: t, label: NOTEBOOK_TAB_NAMES[t], detail: `${lists[t].length}問` }))}
          value={tab}
          onChange={(next) => show({ tab: next, subject: null })}
        />
        {entries.length === 0 ? (
          <section className="empty-state" aria-labelledby="notebook-empty-title">
            <h2 id="notebook-empty-title" className="empty-state__title">
              {EMPTY_TEXTS[tab].title}
            </h2>
            <p>{EMPTY_TEXTS[tab].text}</p>
          </section>
        ) : (
          <>
            {tab === 'mistakes' && <p className="notebook-note">2回続けて正解すると外れます。</p>}
            {counts.length > 1 && (
              <ChoiceChips
                legend="科目"
                name="notebook-subject"
                options={[
                  { value: null, label: `全科目 ${entries.length}` },
                  ...counts.map((c) => ({ value: c.subject, label: `${SUBJECT_SHORT_NAMES[c.subject]} ${c.count}`, ariaLabel: `${c.subject} ${c.count}問` })),
                ]}
                value={subject}
                onChange={(next) => show({ tab, subject: next })}
              />
            )}
            {error !== null && (
              <p className="form-error form-error--block" role="alert">
                {errorMessage(error)}
              </p>
            )}
            <ul className="result-list" aria-label={`${NOTEBOOK_TAB_NAMES[tab]}の問題`}>
              {shown.map(({ question, record }) => {
                // 間違いノートは連続正解の数、ブックマークは最後の回答（○✗ は結果の画面と同じ色にする）
                const status = tab === 'mistakes' ? { kind: 'none', text: streakText(record) } : lastResult(record);
                return (
                  <li key={question.id}>
                    <Link to={`/questions/${question.id}`} state={FORWARD} className={`result-row result-row--${status.kind}`}>
                      <span className="result-row__text">
                        <span className="result-row__id">{question.id}</span>
                        <span className="result-row__meta">{`${question.majorCategory}・${difficultyName(question.difficulty)}`}</span>
                      </span>
                      <span className="result-row__status">{status.text}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </main>
      {shown.length > 0 && (
        <BottomActionBar>
          <button type="button" className="button button--primary" disabled={pending} onClick={() => void begin()}>
            {shown.length}問を解く
          </button>
        </BottomActionBar>
      )}
      <ConfirmDialog
        open={confirming !== null}
        title="新しく始めますか？"
        message={confirming === null ? undefined : `途中の演習（${positionText(confirming)}）は終わりにします。答えた記録は残ります。`}
        confirmLabel="始める"
        onConfirm={start}
        onCancel={() => setConfirming(null)}
      />
    </div>
  );
}
