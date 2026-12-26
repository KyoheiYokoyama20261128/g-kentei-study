import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CERTIFICATIONS } from '../../config/certifications';
import type { MockExam } from '../../domain/exam/MockExam';
import type { MockExamTrend } from '../../domain/exam/MockExamTrend';
import { BottomActionBar } from '../components/BottomActionBar';
import { SegmentedControl } from '../components/Chips';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LoadError } from '../components/LoadError';
import { MockExamTrendChart } from '../components/MockExamTrendChart';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { errorMessage } from '../format/errorMessage';
import {
  activeExamText,
  examHistoryText,
  poolNotes,
  presetLabel,
  restartConfirmMessage,
  subjectScoreText,
  TREND_NEEDS_MORE,
  trendSubjectsTitle,
  trendSummary,
  WEAKEST_SUBJECT_LABEL,
} from '../format/mockExam';
import { useLoad } from '../hooks/useLoad';
import { FORWARD } from '../navigation';
import { useServices } from '../ServiceContext';

/**
 * 得点の推移（PR 23。design.md 5.3 S9）。最新の正答率と前回との差、正答率の折れ線、直近の回を合わせた科目ごとの正答率（低い順）
 */
function TrendSection({ trend }: { trend: MockExamTrend }) {
  const summary = trendSummary(trend.points);
  return (
    <section className="section" aria-labelledby="exam-trend-title">
      <h2 id="exam-trend-title" className="section__title">
        得点の推移
      </h2>
      <div className="card exam-trend">
        {summary !== null && (
          <p className="exam-trend__summary">
            <span className="exam-trend__latest">{summary.latest}</span>
            {summary.change !== null && <span className="exam-trend__change">{summary.change}</span>}
          </p>
        )}
        {trend.points.length >= 2 ? <MockExamTrendChart points={trend.points} /> : <p className="exam-trend__note">{TREND_NEEDS_MORE}</p>}
        <h3 className="exam-trend__subtitle">{trendSubjectsTitle(trend.recentCount)}</h3>
        <ul className="exam-subjects">
          {trend.bySubject.map((score) => {
            const row = subjectScoreText(score);
            return (
              <li key={score.subject} className="exam-subjects__row">
                <span className="exam-subjects__name">
                  <span className="subject-card__code">{score.subject}</span> {row.name}
                  {score.subject === trend.weakest && <span className="exam-trend__weak">{WEAKEST_SUBJECT_LABEL}</span>}
                </span>
                <span className="exam-subjects__score">{row.score}</span>
                <ProgressBar value={score.correct} max={score.total} />
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/**
 * S9 模試の準備（design.md 5.3）。長さ（資格ごと。G検定は29問20分・58問40分・145問100分）を選んで始める。途中の模試があれば「続きから」、
 * 終わった模試は「これまでの結果」（新しい順。押すと S11）
 */
export function MockExamSetupPage() {
  const { certification, mockExam } = useServices();
  const { material, mockExam: rules } = CERTIFICATIONS[certification];
  const navigate = useNavigate();
  const state = useLoad(
    async () => {
      // 先に途中の模試を確かめる（締め切りを過ぎていれば終わらせるので、その後で結果の一覧を読む）
      const active = await mockExam.active();
      const [pool, history, trend] = await Promise.all([mockExam.pool(), mockExam.history(), mockExam.trend()]);
      return { active, pool, history, trend };
    },
    (listener) => mockExam.subscribe(listener),
    [mockExam],
  );
  const [presetIndex, setPresetIndex] = useState(() => rules.presets.indexOf(rules.defaultPreset));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [confirming, setConfirming] = useState(false);
  const preset = rules.presets[presetIndex] ?? rules.defaultPreset;

  const start = async () => {
    setPending(true);
    setError(null);
    try {
      await mockExam.start(preset);
      // 準備の画面を置き換える（模試の×・戻るでホームへ）
      void navigate('/exam/run', { replace: true, state: FORWARD });
    } catch (e) {
      setError(e);
      setPending(false);
      setConfirming(false);
    }
  };
  const askStart = (active: MockExam | null) => {
    if (active !== null) setConfirming(true);
    else void start();
  };

  const data = state.status === 'ready' ? state.data : null;
  const canStart = data !== null && data.pool.length > 0;
  return (
    <div className={`page${canStart ? ' page--with-bar' : ''}`}>
      <PageHeader title="模試" back={{ parent: '/', label: 'ホーム' }} />
      <main className="page__content">
        {state.status === 'loading' && <div aria-busy="true" />}
        {state.status === 'error' && <LoadError error={state.error} />}
        {data !== null && data.active !== null && (
          <Link to="/exam/run" state={FORWARD} className="card continue-card">
            <span className="continue-card__title">途中の模試</span>
            <span className="continue-card__criteria">{presetLabel(data.active.preset)}</span>
            <span className="continue-card__position">{activeExamText(data.active)}</span>
            <span className="button button--primary continue-card__button" aria-hidden="true">
              続きから
            </span>
          </Link>
        )}
        {data !== null && data.pool.length === 0 && (
          <section className="empty-state" aria-labelledby="exam-empty-title">
            <h2 id="exam-empty-title" className="empty-state__title">
              模試に出せる問題がありません
            </h2>
            <p>{material === 'textbook' ? '教材の PDF' : '追加問題ファイル'}を取り込むと、取り込んだ科目から本番と同じ形式で出します。</p>
            <Link to="/import" state={FORWARD} className="button button--primary">
              {material === 'textbook' ? '教材を取り込む' : '問題を取り込む'}
            </Link>
          </section>
        )}
        {canStart && (
          <section className="section" aria-labelledby="exam-preset-title">
            <h2 id="exam-preset-title" className="section__title">
              長さ
            </h2>
            <SegmentedControl
              legend="長さ"
              name="exam-preset"
              options={rules.presets.map((p, i) => ({ value: String(i), label: `${p.questionCount}問`, detail: `${p.timeLimitMs / 60_000}分` }))}
              value={String(presetIndex)}
              onChange={(value) => setPresetIndex(Number(value))}
            />
            <ul className="exam-notes">
              {rules.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
              <li>時間は止まりません（アプリを閉じても進みます）。</li>
              <li>選ぶだけで、正解と解説は終わってからまとめて出します。</li>
              {poolNotes(data.pool, preset, certification).map((note) => (
                <li key={note} className="exam-notes__warning">
                  {note}
                </li>
              ))}
            </ul>
            {error !== null && (
              <p className="form-error form-error--block" role="alert">
                {errorMessage(error)}
              </p>
            )}
          </section>
        )}
        {data !== null && data.trend.points.length > 0 && <TrendSection trend={data.trend} />}
        {data !== null && data.history.length > 0 && (
          <section className="section" aria-labelledby="exam-history-title">
            <h2 id="exam-history-title" className="section__title">
              これまでの結果
            </h2>
            <ul className="card-list">
              {data.history.map((exam) => {
                const row = examHistoryText(exam);
                return (
                  <li key={exam.id}>
                    <Link to={`/exam/result/${exam.id}`} state={FORWARD} className="card exam-history">
                      <span className="exam-history__text">
                        <span className="exam-history__when">{row.when}</span>
                        <span className="exam-history__preset">{row.preset}</span>
                      </span>
                      <span className="exam-history__score">{row.score}</span>
                      <span className="subject-card__chevron" aria-hidden="true">
                        ›
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
      {canStart && (
        <BottomActionBar>
          <button type="button" className="button button--primary" disabled={pending} onClick={() => askStart(data.active)}>
            {presetLabel(preset)}で始める
          </button>
        </BottomActionBar>
      )}
      <ConfirmDialog
        open={confirming}
        title="新しく始めますか？"
        message={data?.active == null ? undefined : restartConfirmMessage(data.active)}
        confirmLabel="始める"
        onConfirm={start}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
