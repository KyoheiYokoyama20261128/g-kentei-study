import { useState, useSyncExternalStore } from 'react';
import { Link, useSearchParams } from 'react-router';
import { QUESTION_COUNT_OPTIONS } from '../../config/quiz';
import { SUBJECT_NAMES, SUBJECT_SHORT_NAMES } from '../../config/subjects';
import { DIFFICULTIES } from '../../domain/question/Difficulty';
import { SUBJECT_CODES, type SubjectCode } from '../../domain/question/SubjectCode';
import { quizCriteria, type QuizCriteria, type QuizOrder, type QuizSource, type QuizStatus } from '../../domain/quiz/QuizCriteria';
import { BottomActionBar } from '../components/BottomActionBar';
import { ChoiceChips, ToggleChips, type ChipOption } from '../components/Chips';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { StartQuizConfirm } from '../components/StartQuizConfirm';
import { errorMessage } from '../format/errorMessage';
import { difficultyName, matchingText, plannedCount, questionCountLabel } from '../format/quiz';
import { useLoad } from '../hooks/useLoad';
import { initialSetup, toggled } from '../hooks/quizSetup';
import { useStartQuiz } from '../hooks/useStartQuiz';
import { useTextbooks } from '../hooks/useTextbooks';
import { FORWARD } from '../navigation';
import { useServices } from '../ServiceContext';

const STATUS_OPTIONS: readonly ChipOption<QuizStatus>[] = [
  { value: 'all', label: 'すべて' },
  { value: 'unanswered', label: '未回答だけ' },
  { value: 'mistakes', label: '間違いノート' },
  { value: 'bookmarked', label: 'ブックマーク' },
  { value: 'due', label: '復習の日が来た問題' },
  { value: 'slow', label: '時間がかかった問題' },
  { value: 'repeated', label: '同じ誤りを繰り返した問題' },
];

/** 出どころ（追加問題ファイルを取り込んだときだけ出す。design.md 4.8） */
const SOURCE_OPTIONS: readonly ChipOption<QuizSource>[] = [
  { value: 'all', label: 'すべて' },
  { value: 'textbook', label: '教材だけ' },
  { value: 'added', label: '追加だけ' },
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
  const { quiz, settings, textbookImport } = useServices();
  // 追加問題ファイルがあるときだけ「出どころ」を出す（無ければ、前回の条件にあってもすべてにする）
  const packs = useLoad(
    () => textbookImport.listPacks(),
    (listener) => textbookImport.subscribe(listener),
    [textbookImport],
  );
  const hasPacks = packs.status === 'ready' && packs.data.length > 0;
  const [params] = useSearchParams();
  const lastCriteria = useSyncExternalStore(
    (listener) => settings.subscribe(listener),
    () => settings.get().lastCriteria,
  );
  // 初期値は開いたときに1回だけ決める（あとは画面の中で選び直す）
  const [criteria, setCriteria] = useState<QuizCriteria>(() => initialSetup(lastCriteria, params.get('subject'), imported));
  const change = (changes: Partial<QuizCriteria>) => setCriteria((current) => quizCriteria({ ...current, ...changes }));
  // 取り込みを消した科目を選んでいたら外して数える（別のタブで消したときなど）
  const effective = quizCriteria({ ...criteria, subjects: criteria.subjects.filter((s) => imported.includes(s)), source: hasPacks ? criteria.source : 'all' });
  const criteriaKey = JSON.stringify(effective);

  const matching = useLoad(
    () => quiz.countMatching(effective),
    (listener) => quiz.subscribe(listener),
    [quiz, criteriaKey],
  );
  const count = matching.status === 'ready' ? plannedCount(matching.data, effective.limit) : null;

  const startQuiz = useStartQuiz();
  const begin = () => {
    // 前回選んだ条件として覚える（次に開いたときの初期値。design.md 5.3 S2）
    settings.update({ lastCriteria: effective });
    void startQuiz.begin(effective);
  };

  const subjectOptions: ChipOption<SubjectCode>[] = SUBJECT_CODES.map((subject) => ({
    value: subject,
    label: SUBJECT_SHORT_NAMES[subject],
    // 読み上げの名前は見えている短い名前から始める（音声で操作するときに見えている名前で押せるように）
    ariaLabel: `${SUBJECT_SHORT_NAMES[subject]}（${subject} ${SUBJECT_NAMES[subject]}${imported.includes(subject) ? '' : '・未取り込み'}）`,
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
          {hasPacks && (
            <ChoiceChips legend="出どころ" name="setup-source" options={SOURCE_OPTIONS} value={effective.source} onChange={(source) => change({ source })} />
          )}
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
        {startQuiz.error !== null && (
          <p className="form-error" role="alert">
            {errorMessage(startQuiz.error)}
          </p>
        )}
      </main>
      <BottomActionBar>
        <button type="button" className="button button--primary" disabled={startQuiz.pending || count === null || count === 0} onClick={begin}>
          {count === null ? '数えています' : `${count}問で始める`}
        </button>
      </BottomActionBar>
      <StartQuizConfirm {...startQuiz.confirm} />
    </>
  );
}
