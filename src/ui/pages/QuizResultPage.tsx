import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Question } from '../../domain/question/Question';
import type { QuestionId } from '../../domain/question/QuestionId';
import type { QuizSession, SessionResult } from '../../domain/quiz/QuizSession';
import { BottomActionBar } from '../components/BottomActionBar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { StatusMessage } from '../components/StatusMessage';
import { errorMessage } from '../format/errorMessage';
import { difficultyName, positionText, resultSummary, retryLabel, timeUpText } from '../format/quiz';
import { useLoad } from '../hooks/useLoad';
import { FORWARD } from '../navigation';
import { useServices } from '../ServiceContext';

interface ResultData {
  readonly session: QuizSession | null;
  readonly questions: ReadonlyMap<QuestionId, Question>;
  /** やり直しを始めると終わりになる途中の演習（ほかのタブで始めたものなど。普通は無い） */
  readonly active: QuizSession | null;
}

type Which = 'wrong' | 'skipped';

/**
 * S4 演習の結果（design.md 5.3）。正解の数・問題ごとの ○✗（タップで問題の詳細）・やり直し。
 * 一覧には問題 ID・分類・難易度だけを出す（問題文の頭は出さない）
 */
export function QuizResultPage() {
  const { id = '' } = useParams();
  // ID が変わったら作り直す（前の ID の内容を出さない）
  return <QuizResult key={id} id={id} />;
}

function QuizResult({ id }: { id: string }) {
  const { quiz } = useServices();
  const navigate = useNavigate();
  const state = useLoad<ResultData>(
    async () => {
      const [session, active] = await Promise.all([quiz.session(id), quiz.activeSession()]);
      const questions = session === null ? new Map<QuestionId, Question>() : await quiz.questionsOf(session.questionIds);
      return { session, questions, active: active?.id === id ? null : active };
    },
    (listener) => quiz.subscribe(listener),
    [quiz, id],
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [confirming, setConfirming] = useState<Which | null>(null);

  const retry = async (which: Which) => {
    setPending(true);
    setError(null);
    try {
      await quiz.retry(id, which);
      void navigate('/quiz', { replace: true });
    } catch (e) {
      setError(e);
      setPending(false);
    }
  };
  const askRetry = (which: Which, active: QuizSession | null) => {
    if (active !== null) setConfirming(which);
    else void retry(which);
  };

  const header = <PageHeader title="演習の結果" />;
  if (state.status !== 'ready') {
    return (
      <div className="page">
        {header}
        <main className="page__content">{state.status === 'error' ? <LoadError error={state.error} /> : <div aria-busy="true" />}</main>
      </div>
    );
  }
  const { session, questions, active } = state.data;
  if (session === null) {
    return (
      <div className="page">
        {header}
        <main className="page__content">
          <StatusMessage>
            <p>この演習の結果は見つかりません。</p>
            <Link to="/" replace className="button button--primary">
              ホームへ
            </Link>
          </StatusMessage>
        </main>
      </div>
    );
  }

  const progress = session.progress();
  const summary = resultSummary(progress);
  const wrongCount = session.wrongIds().length;
  const skippedCount = session.skippedIds().length;
  const primaryRetry: Which | null = wrongCount > 0 ? 'wrong' : skippedCount > 0 ? 'skipped' : null;

  return (
    <div className="page page--with-bar">
      {header}
      <main className="page__content">
        <section className="result-summary" aria-label="結果">
          <p className="result-summary__score">{summary.score}</p>
          {summary.skipped !== null && <p className="result-summary__skipped">{summary.skipped}</p>}
          {session.isFinished() && session.timeBox !== null && session.isTimeUp() && <p className="result-summary__note">{timeUpText(session.timeBox)}</p>}
          {!session.isFinished() && <p className="result-summary__note">途中の演習です（{positionText(session)}）</p>}
        </section>
        {error !== null && (
          <p className="form-error form-error--block" role="alert">
            {errorMessage(error)}
          </p>
        )}
        {primaryRetry === 'wrong' && skippedCount > 0 && (
          <button type="button" className="button button--secondary" disabled={pending} onClick={() => askRetry('skipped', active)}>
            {retryLabel('skipped', skippedCount)}
          </button>
        )}
        <ol className="result-list" aria-label="問題ごとの結果">
          {session.questionIds.map((questionId, i) => (
            <li key={questionId}>
              <ResultRow questionId={questionId} result={session.results[i] ?? null} question={questions.get(questionId)} />
            </li>
          ))}
        </ol>
      </main>
      <BottomActionBar>
        <Link to="/" replace className="button button--secondary">
          ホームへ
        </Link>
        {primaryRetry !== null && (
          <button type="button" className="button button--primary bottom-bar__main" disabled={pending} onClick={() => askRetry(primaryRetry, active)}>
            {retryLabel(primaryRetry, primaryRetry === 'wrong' ? wrongCount : skippedCount)}
          </button>
        )}
      </BottomActionBar>
      <ConfirmDialog
        open={confirming !== null}
        title="新しく始めますか？"
        message={active === null ? undefined : `途中の演習（${positionText(active)}）は終わりにします。答えた記録は残ります。`}
        confirmLabel="始める"
        onConfirm={() => (confirming === null ? undefined : retry(confirming))}
        onCancel={() => setConfirming(null)}
      />
    </div>
  );
}

const RESULT_MARKS: Readonly<Record<'correct' | 'wrong' | 'skipped' | 'none', { symbol: string; text: string }>> = {
  correct: { symbol: '○', text: '正解' },
  wrong: { symbol: '✗', text: '不正解' },
  skipped: { symbol: '−', text: 'とばした' },
  none: { symbol: '・', text: '未回答' },
};

function ResultRow({ questionId, result, question }: { questionId: QuestionId; result: SessionResult | null; question: Question | undefined }) {
  const kind = result === null ? 'none' : result.kind === 'skipped' ? 'skipped' : result.isCorrect ? 'correct' : 'wrong';
  const mark = RESULT_MARKS[kind];
  const body = (
    <>
      <span className="result-row__mark" aria-hidden="true">
        {mark.symbol}
      </span>
      <span className="result-row__text">
        <span className="result-row__id">{questionId}</span>
        <span className="result-row__meta">
          {question === undefined ? '見つかりません（教材を削除した科目）' : `${question.majorCategory}・${difficultyName(question.difficulty)}`}
        </span>
      </span>
      <span className="result-row__status">{mark.text}</span>
    </>
  );
  if (question === undefined) return <div className={`result-row result-row--${kind}`}>{body}</div>;
  return (
    <Link to={`/questions/${questionId}`} state={FORWARD} className={`result-row result-row--${kind}`}>
      {body}
    </Link>
  );
}
