import { Link } from 'react-router';
import type { QuizSession } from '../../domain/quiz/QuizSession';
import { positionText, sessionTitle } from '../format/quiz';
import { FORWARD } from '../navigation';
import { ProgressBar } from './ProgressBar';

/** ホームの一番上の「続きから」（カード全体がボタン。design.md 5.3 S1） */
export function ContinueCard({ session }: { session: QuizSession }) {
  return (
    <Link to="/quiz" state={FORWARD} className="card continue-card">
      <span className="continue-card__title">続きから</span>
      <span className="continue-card__criteria">{sessionTitle(session)}</span>
      <span className="continue-card__position">{positionText(session)}</span>
      <ProgressBar value={session.position} max={session.questionIds.length} />
      <span className="button button--primary continue-card__button" aria-hidden="true">
        続きから
      </span>
    </Link>
  );
}
