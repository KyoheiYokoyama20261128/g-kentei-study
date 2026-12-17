import type { TodayMenu } from '../../domain/learning/StudyPlan';
import { todayMenuCriteria } from '../../domain/quiz/QuizCriteria';
import { errorMessage } from '../format/errorMessage';
import { todayMenuText } from '../format/home';
import { useStartQuiz } from '../hooks/useStartQuiz';
import { StartQuizConfirm } from './StartQuizConfirm';

/**
 * ホームの「今日のメニュー」（design.md 5.3 S1。PR 18）。復習の日が来た問題と、今日の目標の残りを1つの演習で。
 * 途中の演習があれば「新しく始めますか？」を出す
 */
export function TodayMenuCard({ menu }: { menu: TodayMenu }) {
  const start = useStartQuiz({ from: 'home' });
  return (
    <section className="card quick-start" aria-labelledby="today-menu-title">
      <h2 id="today-menu-title" className="card__title">
        今日のメニュー
      </h2>
      <p className="quick-start__criteria">{todayMenuText(menu)}</p>
      {start.error !== null && (
        <p className="form-error" role="alert">
          {errorMessage(start.error)}
        </p>
      )}
      <button type="button" className="button button--primary" disabled={start.pending} onClick={() => void start.begin(todayMenuCriteria(menu))}>
        今日の分を解く
      </button>
      <StartQuizConfirm {...start.confirm} />
    </section>
  );
}
