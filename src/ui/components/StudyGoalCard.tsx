import { Link } from 'react-router';
import { isTodayGoalMet, type TodayGoal } from '../../domain/learning/StudyPlan';
import { needsExamDateReset, NO_EXAM_DATE_TEXT, todayGoalParts, todayGoalText } from '../format/studyPlan';
import { FORWARD } from '../navigation';
import { ProgressBar } from './ProgressBar';

/**
 * ホームの「試験まで 23日・今日の目標 27問（済 5）」（design.md 5.3 S1）と、その下に1周の見通しの1行（PR 26）。
 * 試験日が無い・過ぎたときは、設定（試験日）へのリンクにする
 */
export function StudyGoalCard({ goal, lapLine = null }: { goal: TodayGoal | null; lapLine?: string | null }) {
  if (goal === null || needsExamDateReset(goal)) {
    // 区切りの span の間に読み上げで空白が入らないよう、リンクの名前は1つの文にする
    return (
      <Link to="/settings" state={FORWARD} className="card study-goal study-goal--link" aria-label={goal === null ? NO_EXAM_DATE_TEXT : todayGoalText(goal)}>
        <span className="study-goal__text">{goal === null ? NO_EXAM_DATE_TEXT : <GoalText goal={goal} />}</span>
        <span className="subject-card__chevron" aria-hidden="true">
          ›
        </span>
      </Link>
    );
  }
  const met = isTodayGoalMet(goal);
  return (
    <div className={`card study-goal${met ? ' study-goal--met' : ''}`}>
      <p className="study-goal__text">
        <GoalText goal={goal} />
      </p>
      {goal.kind === 'goal' && goal.target > 0 && <ProgressBar value={goal.done} max={goal.target} />}
      {/* 1周の見通し（PR 26。試験日と比べられるときだけ） */}
      {goal.kind === 'goal' && lapLine !== null && <p className="study-goal__lap">{lapLine}</p>}
    </div>
  );
}

/** 区切りごとに折り返す（区切りの中では折り返さない。狭ければ区切りの中でも折り返す） */
function GoalText({ goal }: { goal: TodayGoal }) {
  return todayGoalParts(goal).map((part) => (
    <span key={part} className="study-goal__part">
      {part}
    </span>
  ));
}
