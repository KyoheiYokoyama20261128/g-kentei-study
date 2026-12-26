import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { SkippedRecordsReport } from '../../application/learning/SkippedRecordsService';
import { CERTIFICATIONS } from '../../config/certifications';
import { QUICK_START_LIMIT } from '../../config/quiz';
import { LAP_PACE_WINDOW_DAYS } from '../../config/studyPlan';
import { todayMenu } from '../../domain/learning/StudyPlan';
import { subjectsOf } from '../../domain/question/Certification';
import { quickStartCriteria, quizCriteria } from '../../domain/quiz/QuizCriteria';
import { LocalDate } from '../../domain/shared/LocalDate';
import { BackupReminderCard } from '../components/BackupReminderCard';
import { BottomActionBar } from '../components/BottomActionBar';
import { CalendarCard } from '../components/CalendarCard';
import { CertificationSheet } from '../components/CertificationSheet';
import { ContinueCard } from '../components/ContinueCard';
import { EmptyMaterial } from '../components/EmptyMaterial';
import { GearIcon, SearchIcon, SwitchIcon } from '../components/icons';
import { LoadError } from '../components/LoadError';
import { MockExamCard } from '../components/MockExamCard';
import { PageHeader } from '../components/PageHeader';
import { QuickStartCard } from '../components/QuickStartCard';
import { ReviewCard } from '../components/ReviewCard';
import { StatsCard } from '../components/StatsCard';
import { StudyGoalCard } from '../components/StudyGoalCard';
import { SubjectCard } from '../components/SubjectCard';
import { TermsCard } from '../components/TermsCard';
import { TodayMenuCard } from '../components/TodayMenuCard';
import { skippedRecordsLines } from '../format/home';
import { lapHomeLine } from '../format/studyPlan';
import { importedNotice } from '../format/textbookSummary';
import { useExamDate } from '../hooks/useExamDate';
import { useImportedSubjects } from '../hooks/useImportedSubjects';
import { useLoad } from '../hooks/useLoad';
import { useNow } from '../hooks/useNow';
import { FORWARD, type NavState } from '../navigation';
import { useServices } from '../ServiceContext';

const UNANSWERED = quizCriteria({ subjects: [], difficulties: [], status: 'unanswered', order: 'sequential', limit: null });

/**
 * S1 ホーム（design.md 5.3）。一番上に「続きから」（途中の演習が無ければ今日のメニュー → 「すぐに解く」。PR 29）、その下に今日のメニューとバックアップの知らせ（PR 18）、
 * 今日の復習（復習の日が来た問題・間違いノート・ブックマーク）、
 * 試験までの日数と今日の目標（「今日」は端末ローカルの0時と、アプリが前面に戻ったときに切り替える）、模試、学習診断、用語カード（PR 34）、学習カレンダー（PR 19）、科目ごとの進み具合と正答率。
 * 左上の［資格］で勉強する資格を切り替える（PR 35。記録・試験日は資格ごと）。
 * 下部の［問題を解く］と科目のカードから出題条件（S2）へ
 */
export function HomePage() {
  const state = useImportedSubjects();
  const { certification, quiz, learning, easyExplanations, mockExam, skippedRecords, backup, settings } = useServices();
  const examDate = useExamDate();
  // 日付が変わったときだけ読み直す（前面に戻るたびに now は新しくなる）
  const today = LocalDate.fromDate(useNow()).toString();
  const quizState = useLoad(
    async () => {
      // 途中の模試を先に確かめる（締め切りを過ぎていれば終わらせて回答を記録するので、その後で記録を読む）
      const activeExam = await mockExam.active();
      const day = LocalDate.parse(today);
      const [active, unanswered, overview, notebook, due, goal, recommendations, backupReminder, calendar, lap, terms] = await Promise.all([
        quiz.activeSession(),
        quiz.countMatching(UNANSWERED),
        learning.overview(),
        learning.notebook(),
        learning.dueForReview(day, examDate),
        examDate === null ? null : learning.todayGoal(examDate, day),
        learning.recommendations(),
        backup.reminder(day),
        learning.calendar(day),
        // 1周の見通しは試験日と比べるときだけ出す（PR 26）
        examDate === null ? null : learning.lapForecast(day, examDate),
        easyExplanations.termCards(),
      ]);
      return {
        active,
        activeExam,
        // 「5分だけ解く」で出す問題（復習の日が来た問題・未回答）があるか
        hasShort: unanswered + due.length > 0,
        quickStart: quickStartCriteria({ unanswered, due: due.length }, recommendations[0]?.criteria ?? null, QUICK_START_LIMIT),
        // 途中の演習が今日始めた今日のメニューなら、続きからで続ける（もう一度始めるカードは出さない。昨日の分なら出す）
        menu: active?.isTodayMenuStartedOn(day) === true ? null : todayMenu(goal, due.length),
        backupReminder,
        calendar,
        overview,
        review: { due: due.length, mistakes: notebook.mistakes.length, bookmarks: notebook.bookmarks.length },
        goal,
        lap,
        termCount: terms.length,
      };
    },
    (listener) => {
      // 設定も購読する（バックアップを書き出した日時で知らせを消す）
      const unsubscribes = [quiz.subscribe(listener), learning.subscribe(listener), mockExam.subscribe(listener), settings.subscribe(listener), easyExplanations.subscribe(listener)];
      return () => {
        for (const unsubscribe of unsubscribes) unsubscribe();
      };
    },
    [quiz, learning, easyExplanations, mockExam, backup, settings, examDate, today],
  );
  const [switching, setSwitching] = useState(false);
  const hasBooks = state.status === 'ready' && state.data.length > 0;
  // カードと科目の一覧は、両方を読み終えてから出す（後からカードが出て一覧が下にずれないように）
  const ready = hasBooks && quizState.status !== 'loading';
  const location = useLocation();
  const navigate = useNavigate();
  const navState = location.state as NavState | null;
  // 保存した数は履歴の state で受け取り、画面の state に移してから履歴からは消す（戻る・再読み込みでまた出ないように）
  const [imported] = useState(() => navState?.imported);
  useEffect(() => {
    if (navState?.imported === undefined) return;
    void navigate(location.pathname, { replace: true, state: { ...navState, imported: undefined } satisfies NavState });
  }, [navState, location.pathname, navigate]);

  // 読み込みで壊れたレコードを読み飛ばしていたら一度だけ知らせる（design.md 3.3。報告は読み込みの後に溜まる）。
  // 報告は1回しか取れないので、StrictMode の再実行で null が返っても前の結果を消さない
  const loaded = state.status !== 'loading' && quizState.status !== 'loading';
  const [skipped, setSkipped] = useState<SkippedRecordsReport | null>(null);
  useEffect(() => {
    if (!loaded) return;
    void skippedRecords.takeReport().then((report) => {
      if (report !== null) setSkipped(report);
    });
  }, [loaded, skippedRecords]);

  return (
    <div className={`page${hasBooks ? ' page--with-bar' : ''}`}>
      <PageHeader
        title={CERTIFICATIONS[certification].title}
        leading={
          <button type="button" className="header-button" aria-haspopup="dialog" onClick={() => setSwitching(true)}>
            <SwitchIcon />
            <span>資格</span>
          </button>
        }
        action={
          <>
            <Link to="/search" state={FORWARD} className="header-button header-button--icon" aria-label="問題を探す">
              <SearchIcon />
            </Link>
            <Link to="/settings" state={FORWARD} className="header-button header-button--icon" aria-label="設定">
              <GearIcon />
            </Link>
          </>
        }
      />
      <main className="page__content">
        {imported !== undefined && (
          <p className="notice" role="status">
            {importedNotice(imported)}
          </p>
        )}
        {skipped !== null &&
          skippedRecordsLines(skipped).map((line) => (
            <p key={line} className="notice notice--warning" role="status">
              {line}
            </p>
          ))}
        {(state.status === 'loading' || (hasBooks && quizState.status === 'loading')) && <div aria-busy="true" />}
        {state.status === 'error' && <LoadError error={state.error} />}
        {state.status === 'ready' && state.data.length === 0 && <EmptyMaterial />}
        {hasBooks && quizState.status === 'ready' && (
          <>
            {quizState.data.active !== null && <ContinueCard session={quizState.data.active} />}
            {quizState.data.menu !== null && <TodayMenuCard menu={quizState.data.menu} />}
            {quizState.data.active === null && (
              <QuickStartCard
                criteria={quizState.data.quickStart}
                secondary={quizState.data.menu !== null}
                short={quizState.data.menu === null && quizState.data.hasShort}
              />
            )}
          </>
        )}
        {hasBooks && quizState.status === 'error' && <LoadError error={quizState.error} />}
        {ready && quizState.status === 'ready' && (
          <>
            {quizState.data.backupReminder !== null && <BackupReminderCard reminder={quizState.data.backupReminder} />}
            <ReviewCard counts={quizState.data.review} />
            <StudyGoalCard goal={quizState.data.goal} lapLine={lapHomeLine(quizState.data.lap, LAP_PACE_WINDOW_DAYS)} />
            <MockExamCard active={quizState.data.activeExam} />
            <StatsCard />
            {quizState.data.termCount > 0 && <TermsCard count={quizState.data.termCount} />}
            <CalendarCard calendar={quizState.data.calendar} />
          </>
        )}
        {state.status === 'ready' && ready && (
          <section className="section" aria-labelledby="home-subjects-title">
            <h2 id="home-subjects-title" className="section__title">
              科目
            </h2>
            <ul className="card-list">
              {subjectsOf(certification).map((subject) => (
                <li key={subject}>
                  <SubjectCard
                    subject={subject}
                    imported={state.data.find((t) => t.subject === subject)}
                    overview={quizState.status === 'ready' ? quizState.data.overview.subjects.find((o) => o.subject === subject) : undefined}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      {hasBooks && (
        <BottomActionBar>
          <Link to="/quiz/new" state={FORWARD} className="button button--primary">
            問題を解く
          </Link>
        </BottomActionBar>
      )}
      <CertificationSheet open={switching} onClose={() => setSwitching(false)} />
    </div>
  );
}
