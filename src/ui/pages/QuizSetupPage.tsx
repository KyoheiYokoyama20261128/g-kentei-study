import { useState, useSyncExternalStore } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { QUESTION_COUNT_OPTIONS } from '../../config/quiz';
import { SUBJECT_NAMES, SUBJECT_SHORT_NAMES } from '../../config/subjects';
import { DIFFICULTIES } from '../../domain/question/Difficulty';
import { SUBJECT_CODES, type SubjectCode } from '../../domain/question/SubjectCode';
import { quizCriteria, type QuizCriteria, type QuizOrder, type QuizStatus } from '../../domain/quiz/QuizCriteria';
import type { QuizSession } from '../../domain/quiz/QuizSession';
import { BottomActionBar } from '../components/BottomActionBar';
import { ChoiceChips, ToggleChips, type ChipOption } from '../components/Chips';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { errorMessage } from '../format/errorMessage';
import { difficultyName, matchingText, plannedCount, positionText, questionCountLabel } from '../format/quiz';
import { useLoad } from '../hooks/useLoad';
import { initialSetup, toggled } from '../hooks/quizSetup';
import { useTextbooks } from '../hooks/useTextbooks';
import { FORWARD, type NavState } from '../navigation';
import { useServices } from '../ServiceContext';

const STATUS_OPTIONS: readonly ChipOption<QuizStatus>[] = [
  { value: 'all', label: 'すべて' },
  { value: 'unanswered', label: '未回答だけ' },
  { value: 'mistakes', label: '間違いノート' },
  { value: 'bookmarked', label: 'ブックマーク' },
];

const ORDER_OPTIONS: readonly ChipOption<QuizOrder>[] = [
  { value: 'sequential', label: '順番どおり' },
  { value: 'shuffled', label: 'シャッフル' },
];

const COUNT_OPTIONS: readonly ChipOption<number | null>[] = QUESTION_COUNT_OPTIONS.map((limit) => ({ value: limit, label: questionCountLabel(limit) }));

/**
 * S2 出題条件（design.md 5.3）。科目・難易度・対象・順番・問題数を選び、「該当 n問」を見て始める。
 * 初期値は前回選んだ条件（設定の lastCriteria）。科目のカードから来たら（?subject=GK02）その科目を選んだ状態で開く
 */
export function QuizSetupPage() {
  const state = useTextbooks();
  return (
    <div className={`page${state.status === 'ready' && state.data.length > 0 ? ' page--with-bar' : ''}`}>
      <PageHeader title="問題を解く" back={{ parent: '/', label: 'ホーム' }} />
      {state.status === 'loading' && (
        <main className="page__content">
          <div aria-busy="true" />
        </main>
      )}
      {state.status === 'error' && (
        <main className="page__content">
          <LoadError error={state.error} />
        </main>
      )}
      {state.status === 'ready' && state.data.length === 0 && (
        <main className="page__content">
          <section className="empty-state" aria-labelledby="setup-empty-title">
            <h2 id="setup-empty-title" className="empty-state__title">
              教材がまだありません
            </h2>
            <p>まず教材の PDF を取り込みます。解析はこの端末の中だけで行います。</p>
            <Link to="/import" state={FORWARD} className="button button--primary">
              教材を取り込む
            </Link>
          </section>
        </main>
      )}
      {state.status === 'ready' && state.data.length > 0 && <SetupForm imported={state.data.map((t) => t.subject)} />}
    </div>
  );
}

function SetupForm({ imported }: { imported: readonly SubjectCode[] }) {
  const { quiz, settings } = useServices();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const lastCriteria = useSyncExternalStore(
    (listener) => settings.subscribe(listener),
    () => settings.get().lastCriteria,
  );
  // 初期値は開いたときに1回だけ決める（あとは画面の中で選び直す）
  const [criteria, setCriteria] = useState<QuizCriteria>(() => initialSetup(lastCriteria, params.get('subject'), imported));
  const change = (changes: Partial<QuizCriteria>) => setCriteria((current) => quizCriteria({ ...current, ...changes }));
  // 取り込みを消した科目を選んでいたら外して数える（別のタブで消したときなど）
  const effective = quizCriteria({ ...criteria, subjects: criteria.subjects.filter((s) => imported.includes(s)) });
  const criteriaKey = JSON.stringify(effective);

  const matching = useLoad(
    () => quiz.countMatching(effective),
    (listener) => quiz.subscribe(listener),
    [quiz, criteriaKey],
  );
  const count = matching.status === 'ready' ? plannedCount(matching.data, effective.limit) : null;

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  /** 始めようとしたときの途中の演習（確認ダイアログに出す） */
  const [confirming, setConfirming] = useState<QuizSession | null>(null);

  const start = async () => {
    setPending(true);
    setError(null);
    try {
      await quiz.start(effective);
      // 演習の画面の「×」で出題条件ではなくホームに戻るよう、この画面を履歴から置き換える
      // （戻れるかどうかはこの画面の state をそのまま渡す。URL を直接開いたときは「×」がホームに置き換える）
      void navigate('/quiz', { replace: true, state: location.state as NavState | null });
    } catch (e) {
      setError(e);
      setPending(false);
    }
  };

  const begin = async () => {
    setPending(true);
    setError(null);
    // 前回選んだ条件として覚える（次に開いたときの初期値。design.md 5.3 S2）
    settings.update({ lastCriteria: effective });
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

  const subjectOptions: ChipOption<SubjectCode>[] = SUBJECT_CODES.map((subject) => ({
    value: subject,
    label: SUBJECT_SHORT_NAMES[subject],
    ariaLabel: imported.includes(subject) ? `${subject} ${SUBJECT_NAMES[subject]}` : `${subject} ${SUBJECT_NAMES[subject]}（未取り込み）`,
    disabled: !imported.includes(subject),
  }));
  const difficultyOptions = DIFFICULTIES.map((difficulty) => ({ value: difficulty, label: difficultyName(difficulty) }));

  return (
    <>
      <main className="page__content">
        <div className="setup-form">
          <ToggleChips
            legend="科目"
            options={subjectOptions}
            selected={effective.subjects}
            onToggle={(subject) => change({ subjects: toggled(effective.subjects, subject) })}
            all={{ label: '全科目', onSelect: () => change({ subjects: [] }) }}
          />
          <ToggleChips
            legend="難易度"
            note="選ばなければすべて"
            options={difficultyOptions}
            selected={effective.difficulties}
            onToggle={(difficulty) => change({ difficulties: toggled(effective.difficulties, difficulty) })}
          />
          <ChoiceChips legend="対象" name="setup-status" options={STATUS_OPTIONS} value={effective.status} onChange={(status) => change({ status })} />
          <ChoiceChips legend="順番" name="setup-order" options={ORDER_OPTIONS} value={effective.order} onChange={(order) => change({ order })} />
          <ChoiceChips legend="問題数" name="setup-limit" options={COUNT_OPTIONS} value={effective.limit} onChange={(limit) => change({ limit })} />
        </div>
        <p className="setup-matching" role="status" aria-live="polite">
          {matching.status === 'ready' && matchingText(matching.data, effective.limit)}
        </p>
        {matching.status === 'ready' && matching.data === 0 && (
          <p className="setup-matching__note">条件に合う問題がありません。条件を変えてください</p>
        )}
        {matching.status === 'error' && <LoadError error={matching.error} />}
        {error !== null && (
          <p className="form-error" role="alert">
            {errorMessage(error)}
          </p>
        )}
      </main>
      <BottomActionBar>
        <button type="button" className="button button--primary" disabled={pending || count === null || count === 0} onClick={() => void begin()}>
          {count === null ? '数えています' : `${count}問で始める`}
        </button>
      </BottomActionBar>
      <ConfirmDialog
        open={confirming !== null}
        title="新しく始めますか？"
        message={confirming === null ? undefined : `途中の演習（${positionText(confirming)}）は終わりにします。答えた記録は残ります。`}
        confirmLabel="始める"
        onConfirm={async () => {
          setConfirming(null);
          await start();
        }}
        onCancel={() => setConfirming(null)}
      />
    </>
  );
}
