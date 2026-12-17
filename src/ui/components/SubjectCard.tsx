import { Link } from 'react-router';
import { SUBJECT_NAMES } from '../../config/subjects';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import type { Textbook } from '../../domain/question/Textbook';
import { textbookCountText } from '../format/textbookSummary';
import { FORWARD } from '../navigation';

/**
 * ホームの科目のカード（design.md 5.3 S1）。いまは問題の数だけ（進み具合・正答率・出題条件への移動は PR 9 で足す）。
 * 取り込んでいない科目は「未取り込み」と［取り込む］
 */
export function SubjectCard({ subject, textbook }: { subject: SubjectCode; textbook: Textbook | undefined }) {
  return (
    <div className="card subject-card">
      <p className="subject-card__title">
        <span className="subject-card__code">{subject}</span> {SUBJECT_NAMES[subject]}
      </p>
      {textbook === undefined ? (
        <div className="subject-card__row">
          <span className="subject-card__muted">未取り込み</span>
          <Link to="/import" state={FORWARD} className="button button--secondary subject-card__action" aria-label={`${subject} を取り込む`}>
            取り込む
          </Link>
        </div>
      ) : (
        <>
          <p className="subject-card__count">{textbookCountText(textbook)}</p>
          {!textbook.isComplete() && (
            <p className="subject-card__warning">
              <span aria-hidden="true">⚠ </span>
              {textbook.problemCount}問を読めませんでした。取り込み直せます
            </p>
          )}
        </>
      )}
    </div>
  );
}
