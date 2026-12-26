import { Link } from 'react-router';
import { CERTIFICATIONS } from '../../config/certifications';
import type { MockExam } from '../../domain/exam/MockExam';
import { activeExamText, presetLabel } from '../format/mockExam';
import { FORWARD } from '../navigation';
import { useServices } from '../ServiceContext';

/**
 * ホームの模試のカード（design.md 5.3 S1。カード全体がリンク）。途中の模試があれば位置と締め切りの時刻で、模試の画面（S10）へ。
 * 無ければ準備の画面（S9）へ
 */
export function MockExamCard({ active }: { active: MockExam | null }) {
  const { certification } = useServices();
  const shortest = CERTIFICATIONS[certification].mockExam.presets[0]!;
  return (
    <Link to={active === null ? '/exam' : '/exam/run'} state={FORWARD} className="card nav-card">
      <span className="nav-card__text">
        <span className="nav-card__title">{active === null ? '模試' : '途中の模試があります'}</span>
        <span className="nav-card__detail">{active === null ? `本番と同じ形式で、時間を計って解く（${presetLabel(shortest)}から）` : activeExamText(active)}</span>
      </span>
      <span className="subject-card__chevron" aria-hidden="true">
        ›
      </span>
    </Link>
  );
}
