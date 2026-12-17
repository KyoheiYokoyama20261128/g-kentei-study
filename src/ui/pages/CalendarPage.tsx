import { CALENDAR_LEVEL_THRESHOLDS } from '../../config/calendar';
import type { StudyCalendar } from '../../domain/learning/StudyCalendar';
import { LocalDate } from '../../domain/shared/LocalDate';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { calendarLevel, dayText, legendText, rangeSummaryText, streakText, weekdayName, weekHeading } from '../format/calendar';
import { useLoad } from '../hooks/useLoad';
import { useNow } from '../hooks/useNow';
import { useServices } from '../ServiceContext';

/**
 * S13 学習カレンダー（design.md 5.3。PR 19）。続いた日数と、直近の週の日ごとの回答数（色の濃さ）。
 * 「今日」は端末ローカルの日付（0時とアプリが前面に戻ったときに切り替える）
 */
export function CalendarPage() {
  const { learning } = useServices();
  // 日付が変わったときだけ読み直す
  const today = LocalDate.fromDate(useNow()).toString();
  const state = useLoad<StudyCalendar>(
    () => learning.calendar(LocalDate.parse(today)),
    (listener) => learning.subscribe(listener),
    [learning, today],
  );

  return (
    <div className="page">
      <PageHeader title="学習カレンダー" back={{ parent: '/', label: 'ホーム' }} />
      <main className="page__content">
        {state.status === 'loading' && <div aria-busy="true" />}
        {state.status === 'error' && <LoadError error={state.error} />}
        {state.status === 'ready' && <CalendarView calendar={state.data} today={LocalDate.parse(today)} />}
      </main>
    </div>
  );
}

function CalendarView({ calendar, today }: { calendar: StudyCalendar; today: LocalDate }) {
  const weekdays = [0, 1, 2, 3, 4, 5, 6];
  return (
    <>
      <section className="card calendar-summary" aria-labelledby="calendar-streak-title">
        <h2 id="calendar-streak-title" className="calendar-summary__streak">
          {streakText(calendar)}
        </h2>
        <p className="calendar-summary__detail">いちばん長く続いた日数: {calendar.longestStreak}日</p>
      </section>

      <section className="section" aria-labelledby="calendar-days-title">
        <h2 id="calendar-days-title" className="section__title">
          日ごとの回答数
        </h2>
        <div className="card calendar">
          <table className="calendar__table">
            <caption className="visually-hidden">直近{calendar.weeks.length}週間の日ごとの回答数（列が週、行が曜日）</caption>
            <thead>
              <tr>
                <td className="calendar__corner" />
                {calendar.weeks.map((week, i) => {
                  const heading = weekHeading(week, i);
                  return (
                    <th key={heading.label} scope="col" className="calendar__month">
                      <span aria-hidden="true">{heading.month}</span>
                      <span className="visually-hidden">{heading.label}</span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {weekdays.map((weekday) => (
                <tr key={weekday}>
                  <th scope="row" className="calendar__weekday">
                    {weekdayName(weekday)}
                  </th>
                  {calendar.weeks.map((week) => {
                    const day = week[weekday]!;
                    if (day.future) return <td key={day.date.toString()} className="calendar__day calendar__day--future" />;
                    return (
                      <td key={day.date.toString()} className="calendar__day">
                        <span
                          className={`calendar__cell${day.date.equals(today) ? ' calendar__cell--today' : ''}`}
                          data-level={calendarLevel(day.count, CALENDAR_LEVEL_THRESHOLDS)}
                        />
                        <span className="visually-hidden">{dayText(day)}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="calendar__legend" aria-hidden="true">
            <span>少</span>
            {[0, ...CALENDAR_LEVEL_THRESHOLDS.map((_, i) => i + 1)].map((level) => (
              <span key={level} className="calendar__cell" data-level={level} />
            ))}
            <span>多</span>
          </div>
          <p className="calendar__note">{legendText(CALENDAR_LEVEL_THRESHOLDS)}。枠で囲んだ日が今日です。</p>
        </div>
        <p className="calendar__note">{rangeSummaryText(calendar)}</p>
      </section>
    </>
  );
}
