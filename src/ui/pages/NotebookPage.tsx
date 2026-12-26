import { Link, useLocation, useSearchParams } from 'react-router';
import { CONFIRM_AFTER_DAYS, REVIEW_INTERVALS_DAYS } from '../../config/reviewIntervals';
import { FINAL_REVIEW_DAYS } from '../../config/studyPlan';
import { SUBJECT_SHORT_NAMES } from '../../config/subjects';
import type { LearningRecord } from '../../domain/learning/LearningRecord';
import type { NotebookEntry } from '../../domain/learning/LearningRecords';
import { subjectsOf } from '../../domain/question/Certification';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import { quizCriteria, type QuizStatus } from '../../domain/quiz/QuizCriteria';
import { LocalDate } from '../../domain/shared/LocalDate';
import { BottomActionBar } from '../components/BottomActionBar';
import { ChoiceChips, SegmentedControl } from '../components/Chips';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { StartQuizConfirm } from '../components/StartQuizConfirm';
import { errorMessage } from '../format/errorMessage';
import {
  confirmRuleText,
  countBySubject,
  dueText,
  examDateRuleText,
  UNSURE_REVIEW_RULE,
  lastResult,
  NOTEBOOK_TAB_LABEL_PARTS,
  NOTEBOOK_TAB_NAMES,
  NOTEBOOK_TABS,
  notebookTabOf,
  reviewRuleText,
  streakText,
  type NotebookTab,
} from '../format/notebook';
import { difficultyName, REPEATED_MISTAKE_LABEL } from '../format/quiz';
import { useExamDate } from '../hooks/useExamDate';
import { useLoad } from '../hooks/useLoad';
import { useNow } from '../hooks/useNow';
import { useStartQuiz } from '../hooks/useStartQuiz';
import { FORWARD, type NavState } from '../navigation';
import { useServices } from '../ServiceContext';

const REVIEW_RULE = `${reviewRuleText(REVIEW_INTERVALS_DAYS)}${UNSURE_REVIEW_RULE}${confirmRuleText(CONFIRM_AFTER_DAYS)}${examDateRuleText(FINAL_REVIEW_DAYS)}`;
const MISTAKES_RULE = `${UNSURE_REVIEW_RULE}「自信なし」を付けずに2回続けて正解すると外れます。`;

const EMPTY_TEXTS: Readonly<Record<NotebookTab, { title: string; text: string }>> = {
  due: { title: '今日復習する問題はありません', text: REVIEW_RULE },
  mistakes: { title: '間違いノートは空です', text: `間違えた問題がここに入ります。${MISTAKES_RULE}` },
  bookmarks: { title: 'ブックマークはありません', text: '演習や問題の詳細で ☆ を押すと、ここに入ります。' },
};

/** 一覧の上に出すタブごとの説明（外れる決まり） */
const NOTES: Readonly<Record<NotebookTab, string | null>> = { due: REVIEW_RULE, mistakes: MISTAKES_RULE, bookmarks: null };

/** タブの問題を解くときの出題条件の対象 */
const TAB_STATUSES: Readonly<Record<NotebookTab, QuizStatus>> = { due: 'due', mistakes: 'mistakes', bookmarks: 'bookmarked' };

/** 一覧の行（復習の日のタブだけ予定日がある） */
type Row = NotebookEntry & { readonly dueOn?: LocalDate };

/**
 * S8 復習（design.md 5.3）。3つのタブ（?tab=due|mistakes|bookmarks）と科目（?subject=GK02）で絞り、
 * 一覧の問題から問題の詳細（S5）へ、［n問を解く］で演習（S3）へ。
 * タブと科目は URL に入れる（問題の詳細から戻ったときに同じ表示に戻る）。
 * 復習の日は端末ローカルの「今日」で決める（0時とアプリが前面に戻ったときに切り替える）
 */
export function NotebookPage() {
  const { certification, learning } = useServices();
  const examDate = useExamDate();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  // 日付が変わったときだけ読み直す（前面に戻るたびに now は新しくなる）
  const today = LocalDate.fromDate(useNow()).toString();
  const state = useLoad(
    async () => {
      const [notebook, due] = await Promise.all([learning.notebook(), learning.dueForReview(LocalDate.parse(today), examDate)]);
      return { ...notebook, due, today: LocalDate.parse(today) };
    },
    (listener) => learning.subscribe(listener),
    [learning, today, examDate],
  );
  const tab = notebookTabOf(params.get('tab'));
  const startQuiz = useStartQuiz();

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

  const lists: Readonly<Record<NotebookTab, readonly Row[]>> = {
    due: state.data.due,
    mistakes: state.data.mistakes,
    bookmarks: state.data.bookmarks,
  };
  const entries = lists[tab];
  const counts = countBySubject(entries, subjectsOf(certification));
  // URL の科目がこのタブに無ければ（外れた・別のタブで選んだ）全科目にする
  const requested = params.get('subject');
  const subject = counts.find((c) => c.subject === requested)?.subject ?? null;
  const shown = subject === null ? entries : entries.filter((e) => e.question.subject === subject);
  const criteria = quizCriteria({
    subjects: subject === null ? [] : [subject],
    difficulties: [],
    status: TAB_STATUSES[tab],
    order: 'sequential',
    limit: null,
  });

  return (
    <div className={`page${shown.length > 0 ? ' page--with-bar' : ''}`}>
      {header}
      <main className="page__content">
        <SegmentedControl
          legend="表示する一覧"
          name="notebook-tab"
          options={NOTEBOOK_TABS.map((t) => ({ value: t, label: NOTEBOOK_TAB_LABEL_PARTS[t], detail: `${lists[t].length}問` }))}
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
            {NOTES[tab] !== null && <p className="notebook-note">{NOTES[tab]}</p>}
            {counts.length > 1 && (
              <ChoiceChips
                legend="科目"
                name="notebook-subject"
                options={[
                  { value: null, label: `全科目 ${entries.length}` },
                  ...counts.map((c) => ({ value: c.subject, label: `${SUBJECT_SHORT_NAMES[c.subject]} ${c.count}`, ariaLabel: `${SUBJECT_SHORT_NAMES[c.subject]} ${c.count}問（${c.subject}）` })),
                ]}
                value={subject}
                onChange={(next) => show({ tab, subject: next })}
              />
            )}
            {startQuiz.error !== null && (
              <p className="form-error form-error--block" role="alert">
                {errorMessage(startQuiz.error)}
              </p>
            )}
            <ul className="result-list" aria-label={`${NOTEBOOK_TAB_NAMES[tab]}の問題`}>
              {shown.map(({ question, record, dueOn }) => {
                const status = rowStatus(tab, record, dueOn, state.data.today);
                return (
                  <li key={question.id}>
                    <Link to={`/questions/${question.id}`} state={FORWARD} className={`result-row result-row--${status.kind}`}>
                      <span className="result-row__text">
                        <span className="result-row__id">{question.id}</span>
                        <span className="result-row__meta">{`${question.majorCategory}・${difficultyName(question.difficulty)}`}</span>
                        {tab === 'mistakes' && record.hasRepeatedMistake() && <span className="result-row__badge">{REPEATED_MISTAKE_LABEL}</span>}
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
          <button type="button" className="button button--primary" disabled={startQuiz.pending} onClick={() => void startQuiz.begin(criteria)}>
            {shown.length}問を解く
          </button>
        </BottomActionBar>
      )}
      <StartQuizConfirm {...startQuiz.confirm} />
    </div>
  );
}

/** 行の右側: 復習の日は予定日、間違いノートは連続正解の数、ブックマークは最後の回答（○✗ は結果の画面と同じ色にする） */
function rowStatus(tab: NotebookTab, record: LearningRecord, dueOn: LocalDate | undefined, today: LocalDate): { kind: string; text: string } {
  if (tab === 'due' && dueOn !== undefined) return { kind: 'none', text: dueText(dueOn, today) };
  if (tab === 'mistakes') return { kind: 'none', text: streakText(record) };
  return lastResult(record);
}
