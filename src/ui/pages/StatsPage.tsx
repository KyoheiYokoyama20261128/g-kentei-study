import { Link } from 'react-router';
import { CERTIFICATIONS } from '../../config/certifications';
import { LAP_PACE_WINDOW_DAYS } from '../../config/studyPlan';
import { SUBJECT_NAMES, SUBJECT_SHORT_NAMES } from '../../config/subjects';
import type { FirstAttemptStats } from '../../domain/learning/FirstAttemptStats';
import type { LapForecast } from '../../domain/learning/LapForecast';
import { REPEATED_MISTAKE_COUNT } from '../../domain/learning/LearningRecord';
import { averageElapsedMs, type LearningStats, type Recommendation, type StatsCounts } from '../../domain/learning/LearningStats';
import { LocalDate } from '../../domain/shared/LocalDate';
import { repeatedMistakesCriteria, slowQuestionsCriteria, type QuizCriteria } from '../../domain/quiz/QuizCriteria';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { StartQuizConfirm } from '../components/StartQuizConfirm';
import { errorMessage } from '../format/errorMessage';
import { difficultyName } from '../format/quiz';
import { lapStatsText } from '../format/studyPlan';
import {
  accuracyText,
  averageText,
  firstAttemptDetailText,
  firstAttemptText,
  latestComparisonText,
  paceComparisonText,
  reasonParts,
  repeatedRuleText,
  slowRuleText,
  statsDetailText,
  weekRangeText,
} from '../format/stats';
import { useExamDate } from '../hooks/useExamDate';
import { useLoad } from '../hooks/useLoad';
import { useNow } from '../hooks/useNow';
import { useStartQuiz } from '../hooks/useStartQuiz';
import { FORWARD } from '../navigation';
import { useServices } from '../ServiceContext';

interface StatsData {
  readonly stats: LearningStats;
  readonly recommendations: readonly Recommendation[];
  readonly lap: LapForecast | null;
  readonly firstAttempts: FirstAttemptStats;
}

/**
 * S12 学習診断（design.md 5.3）。次にやるべき分野（［解く］でその分野の演習を始める）、実力の目安（初めての回答だけの正答率。PR 30）、解くペース（平均の所要時間と時間がかかった問題。PR 21）と、
 * 科目・難易度ごとの正答率。
 * 科目を開くと大分類ごとの正答率が出る。正答率は最新の回答で数え、すべての回答の正答率を参考に添える（8.2 Q12）
 */
export function StatsPage() {
  const { certification, learning } = useServices();
  const examDate = useExamDate();
  // 日付が変わったときだけ読み直す（1周の見通しのペースは今日で決まる。PR 26）
  const today = LocalDate.fromDate(useNow()).toString();
  const state = useLoad<StatsData>(
    async () => {
      const [stats, recommendations, lap, firstAttempts] = await Promise.all([
        learning.stats(),
        learning.recommendations(),
        learning.lapForecast(LocalDate.parse(today), examDate),
        learning.firstAttempts(),
      ]);
      return { stats, recommendations, lap, firstAttempts };
    },
    (listener) => learning.subscribe(listener),
    [learning, today, examDate],
  );
  const startQuiz = useStartQuiz();

  const header = <PageHeader title="学習診断" back={{ parent: '/', label: 'ホーム' }} />;
  if (state.status !== 'ready') {
    return (
      <div className="page">
        {header}
        <main className="page__content">{state.status === 'error' ? <LoadError error={state.error} /> : <div aria-busy="true" />}</main>
      </div>
    );
  }
  const { stats, recommendations, lap, firstAttempts } = state.data;
  if (stats.total.questionCount === 0) {
    const usesPdf = CERTIFICATIONS[certification].material === 'textbook';
    return (
      <div className="page">
        {header}
        <main className="page__content">
          <section className="empty-state" aria-labelledby="stats-empty-title">
            <h2 id="stats-empty-title" className="empty-state__title">
              {usesPdf ? '教材がまだありません' : '問題がまだありません'}
            </h2>
            <p>{usesPdf ? '教材' : '問題'}を取り込んで問題を解くと、科目・分野ごとの正答率と、次にやるべき分野を出します。</p>
            <Link to="/import" state={FORWARD} className="button button--primary">
              {usesPdf ? '教材を取り込む' : '問題を取り込む'}
            </Link>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="page">
      {header}
      <main className="page__content">
        <section className="section" aria-labelledby="stats-next-title">
          <h2 id="stats-next-title" className="section__title">
            次にやるべき分野
          </h2>
          {stats.total.answeredCount === 0 && <p className="stats-note">まだ回答がありません。未回答の多い分野から出します。</p>}
          {startQuiz.error !== null && (
            <p className="form-error form-error--block" role="alert">
              {errorMessage(startQuiz.error)}
            </p>
          )}
          {recommendations.length === 0 ? (
            <p className="stats-note">いまは提案がありません。未回答・間違いノートの問題が無く、どの分野も正答率が高くなっています。</p>
          ) : (
            <ol className="card-list recommend-list">
              {recommendations.map(({ category, reason, criteria }, index) => (
                <li key={`${category.subject}:${category.major}`} className="card recommend">
                  <span className="recommend__rank" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="recommend__text">
                    <span className="recommend__subject">{`${category.subject} ${SUBJECT_SHORT_NAMES[category.subject]}`}</span>
                    <span className="recommend__major">{category.major}</span>
                    <span className="recommend__reason">
                      {reasonParts(reason).map((part) => (
                        <span key={part} className="recommend__reason-part">
                          {part}
                        </span>
                      ))}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="button button--secondary recommend__start"
                    disabled={startQuiz.pending}
                    aria-label={`${category.subject}・${category.major}を解く`}
                    onClick={() => void startQuiz.begin(criteria)}
                  >
                    解く
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>

        {lap !== null && <LapSection forecast={lap} />}

        <FirstAttemptSection stats={firstAttempts} latest={stats.total} />

        <PaceSection counts={stats.total} pending={startQuiz.pending} onStart={() => void startQuiz.begin(slowQuestionsCriteria())} />

        <section className="section" aria-labelledby="stats-repeated-title">
          <h2 id="stats-repeated-title" className="section__title">
            同じ誤りの繰り返し
          </h2>
          <CountCard
            countText={`同じ誤りを繰り返した問題 ${stats.total.repeatedMistakeCount}問`}
            ruleText={repeatedRuleText(REPEATED_MISTAKE_COUNT)}
            count={stats.total.repeatedMistakeCount}
            pending={startQuiz.pending}
            criteria={repeatedMistakesCriteria()}
            onStart={(criteria) => void startQuiz.begin(criteria)}
          />
        </section>

        <section className="section" aria-labelledby="stats-subjects-title">
          <h2 id="stats-subjects-title" className="section__title">
            科目ごと
          </h2>
          <p className="stats-note">科目を開くと、大分類ごとの正答率が出ます。</p>
          <ul className="stats-list">
            {stats.subjects.map((subject) => (
              <li key={subject.subject}>
                <details className="stats-item">
                  <summary className="stats-item__summary">
                    <StatsRow name={`${subject.subject} ${SUBJECT_NAMES[subject.subject]}`} counts={subject} />
                    <span className="stats-item__chevron" aria-hidden="true">
                      ›
                    </span>
                  </summary>
                  <ul className="stats-item__body" aria-label={`${subject.subject}の大分類ごと`}>
                    {subject.categories.map((category) => (
                      <li key={category.category.major}>
                        <StatsRow name={category.category.major} counts={category} />
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </section>

        <section className="section" aria-labelledby="stats-difficulties-title">
          <h2 id="stats-difficulties-title" className="section__title">
            難易度ごと
          </h2>
          <ul className="stats-list stats-list--plain">
            {stats.difficulties.map((difficulty) => (
              <li key={difficulty.difficulty}>
                <StatsRow name={difficultyName(difficulty.difficulty)} counts={difficulty} />
              </li>
            ))}
          </ul>
        </section>

        <p className="stats-note">
          正答率は、答えた問題のうち最新の回答が正解だった割合です。「すべての回答では」は、解き直した回も含めた割合です。
        </p>
      </main>
      <StartQuizConfirm {...startQuiz.confirm} />
    </div>
  );
}

/** 1周の見通し（PR 26。design.md 5.3 S12）。いまある問題すべてに1回以上答えるまでの見込みと、試験日との比べ */
function LapSection({ forecast }: { forecast: LapForecast }) {
  const text = lapStatsText(forecast, LAP_PACE_WINDOW_DAYS);
  const behind = forecast.kind === 'progress' && forecast.exam !== null && !forecast.exam.onTrack;
  return (
    <section className="section" aria-labelledby="stats-lap-title">
      <h2 id="stats-lap-title" className="section__title">
        1周の見通し
      </h2>
      <div className="card stats-lap">
        <p className="stats-lap__headline">{text.headline}</p>
        {forecast.kind === 'progress' && <ProgressBar value={forecast.answered} max={forecast.total} />}
        {text.lines.map((line, i) => (
          <p key={line} className={`stats-lap__line${behind && i === text.lines.length - 1 ? ' stats-lap__line--behind' : ''}`}>
            {line}
          </p>
        ))}
      </div>
    </section>
  );
}

/** 実力の目安（PR 30）: 初めての回答だけの正答率を、全体（最新の回答での正答率と並べて）・週ごと・科目ごとに */
function FirstAttemptSection({ stats, latest }: { stats: FirstAttemptStats; latest: StatsCounts }) {
  const { total, weeks, subjects } = stats;
  return (
    <section className="section" aria-labelledby="stats-first-title">
      <h2 id="stats-first-title" className="section__title">
        実力の目安
      </h2>
      {total.answeredCount === 0 ? (
        <p className="stats-note">まだ回答がありません。問題を解くと、初めて解いたときの正答率を週・科目ごとに出します。</p>
      ) : (
        <div className="card stats-first">
          <p className="stats-first__headline">{`初めて解いたときの正答率 ${firstAttemptText(total)}`}</p>
          <p>{`${firstAttemptDetailText(total)}。${latestComparisonText(latest)}`}</p>
          <p className="stats-note">
            解き直しても変わらないので、初めて見る問題をどれだけ解けるかの目安になります。問題が少ない週・科目は、割合が大きく動きます。
          </p>
          <h3 id="stats-first-weeks" className="stats-first__title">
            週ごと
          </h3>
          <ul className="stats-first__list" aria-labelledby="stats-first-weeks">
            {weeks.map((week) => (
              <li key={week.startsOn.toString()}>
                <RatioRow name={weekRangeText(week)} value={firstAttemptText(week)} part={week.firstCorrectCount} whole={week.answeredCount} detail={firstAttemptDetailText(week)} />
              </li>
            ))}
          </ul>
          <h3 id="stats-first-subjects" className="stats-first__title">
            科目ごと
          </h3>
          <ul className="stats-first__list" aria-labelledby="stats-first-subjects">
            {subjects.map((s) => (
              <li key={s.subject}>
                <RatioRow
                  name={`${s.subject} ${SUBJECT_SHORT_NAMES[s.subject]}`}
                  value={firstAttemptText(s)}
                  part={s.firstCorrectCount}
                  whole={s.answeredCount}
                  detail={firstAttemptDetailText(s)}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** 解くペース（PR 21）: 1問あたりの平均と本番のペースとの比べ、時間がかかった問題と［n問を解く］ */
function PaceSection({ counts, pending, onStart }: { counts: StatsCounts; pending: boolean; onStart: () => void }) {
  const { certification } = useServices();
  const average = averageElapsedMs(counts);
  return (
    <section className="section" aria-labelledby="stats-pace-title">
      <h2 id="stats-pace-title" className="section__title">
        解くペース
      </h2>
      {average === null ? (
        <p className="stats-note">まだ回答がありません。問題を解くと、1問あたりの平均の時間を本番のペースと比べます。</p>
      ) : (
        <div className="card pace">
          <p className="pace__average">{averageText(counts)}</p>
          <p className="pace__compare">{paceComparisonText(average, CERTIFICATIONS[certification].examPaceMs)}</p>
          <div className="pace__slow">
            <CountBody countText={`時間がかかった問題 ${counts.slowCount}問`} ruleText={slowRuleText(certification)} count={counts.slowCount} pending={pending} onStart={onStart} />
          </div>
        </div>
      )}
    </section>
  );
}

/** 問題の数・決まりの説明・［n問を解く］（1問以上あるときだけ。時間がかかった問題・同じ誤りの繰り返し） */
function CountBody({ countText, ruleText, count, pending, onStart }: { countText: string; ruleText: string; count: number; pending: boolean; onStart: () => void }) {
  return (
    <>
      <p className="pace__slow-text">
        <span className="pace__slow-count">{countText}</span>
        <span className="pace__slow-rule">{ruleText}</span>
      </p>
      {count > 0 && (
        <button type="button" className="button button--secondary" disabled={pending} onClick={onStart}>
          {`${count}問を解く`}
        </button>
      )}
    </>
  );
}

/** カードに入れた CountBody（同じ誤りの繰り返し。PR 22） */
function CountCard(props: { countText: string; ruleText: string; count: number; pending: boolean; criteria: QuizCriteria; onStart: (criteria: QuizCriteria) => void }) {
  const { criteria, onStart, ...rest } = props;
  return (
    <div className="card">
      <CountBody {...rest} onStart={() => onStart(criteria)} />
    </div>
  );
}

/** 名前・正答率・正答率の棒・回答済みの数（とすべての回答の正答率）の1行 */
function StatsRow({ name, counts }: { name: string; counts: StatsCounts }) {
  return <RatioRow name={name} value={accuracyText(counts)} part={counts.latestCorrectCount} whole={counts.answeredCount} detail={statsDetailText(counts)} />;
}

/** 名前・割合・割合の棒・下の小さな文の1行 */
function RatioRow({ name, value, part, whole, detail }: { name: string; value: string; part: number; whole: number; detail: string }) {
  return (
    <span className="stats-row">
      <span className="stats-row__name">{name}</span>
      <span className="stats-row__value">{value}</span>
      <ProgressBar value={part} max={whole} />
      <span className="stats-row__detail">{detail}</span>
    </span>
  );
}
