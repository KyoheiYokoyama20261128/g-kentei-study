import { Link } from 'react-router';
import { SUBJECT_NAMES } from '../../config/subjects';
import type { SubjectOverview } from '../../domain/learning/LearningRecords';
import type { ImportedSubject } from '../../domain/question/ImportedSubject';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import { accuracyText, subjectProgressText } from '../format/home';
import { FORWARD } from '../navigation';
import { ProgressBar } from './ProgressBar';

/**
 * ホームの科目のカード（design.md 5.3 S1）。取り込んだ科目は進み具合と正答率を出し、カード全体がその科目を選んだ
 * 出題条件（S2）へのリンク。取り込んでいない科目は「未取り込み」と［取り込む］
 */
export function SubjectCard({
  subject,
  imported,
  overview,
}: {
  subject: SubjectCode;
  imported: ImportedSubject | undefined;
  overview: SubjectOverview | undefined;
}) {
  const title = (
    <span className="subject-card__title">
      <span className="subject-card__code">{subject}</span> {SUBJECT_NAMES[subject]}
    </span>
  );
  if (imported === undefined) {
    return (
      <div className="card subject-card">
        {title}
        <div className="subject-card__row">
          <span className="subject-card__muted">未取り込み</span>
          <Link to="/import" state={FORWARD} className="button button--secondary subject-card__action" aria-label={`${subject} を取り込む`}>
            取り込む
          </Link>
        </div>
      </div>
    );
  }
  const counts = overview ?? { answeredCount: 0, questionCount: imported.questionCount, latestCorrectCount: 0 };
  return (
    <Link to={`/quiz/new?subject=${subject}`} state={FORWARD} className="card subject-card subject-card--link">
      <span className="subject-card__head">
        {title}
        <span className="subject-card__chevron" aria-hidden="true">
          ›
        </span>
      </span>
      <span className="subject-card__stats">
        <span className="subject-card__count">{subjectProgressText(counts)}</span>
        <span className="subject-card__accuracy">{accuracyText(counts)}</span>
      </span>
      <ProgressBar value={counts.answeredCount} max={counts.questionCount} />
      {imported.problemCount > 0 && (
        <span className="subject-card__warning">
          <span aria-hidden="true">⚠ </span>
          {imported.problemCount}問を読めませんでした。設定から取り込み直せます
        </span>
      )}
    </Link>
  );
}
