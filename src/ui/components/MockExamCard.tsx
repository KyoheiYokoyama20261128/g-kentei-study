import { Link } from 'react-router';
import type { MockExam } from '../../domain/exam/MockExam';
import { activeExamText } from '../format/mockExam';
import { FORWARD } from '../navigation';

/**
 * ホームの模試のカード（design.md 5.3 S1。カード全体がリンク）。途中の模試があれば位置と締め切りの時刻で、模試の画面（S10）へ。
 * 無ければ準備の画面（S9）へ
 */
export function MockExamCard({ active }: { active: MockExam | null }) {
  return (
    <Link to={active === null ? '/exam' : '/exam/run'} state={FORWARD} className="card exam-card">
      <span className="exam-card__text">
        <span className="exam-card__title">{active === null ? '模試' : '途中の模試があります'}</span>
        <span className="exam-card__detail">{active === null ? '本番と同じ形式で、時間を計って解く（29問・20分から）' : activeExamText(active)}</span>
      </span>
      <span className="subject-card__chevron" aria-hidden="true">
        ›
      </span>
    </Link>
  );
}
