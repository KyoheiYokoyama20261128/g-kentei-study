import { useId } from 'react';
import type { MockExam } from '../../domain/exam/MockExam';
import { gridCellLabel } from '../format/mockExam';
import { Modal } from './Modal';

/**
 * D2 問題の一覧シート（模試の画面の上。design.md 5.3）。番号の格子で、答えた・見直す・未回答・いまの問題を
 * 色だけでなく記号（✓・⚑）と枠でも示す。番号を押すとその問題へ移る
 */
export function MockExamGridSheet({
  open,
  exam,
  onSelect,
  onClose,
}: {
  open: boolean;
  exam: MockExam;
  onSelect: (index: number) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  return (
    <Modal open={open} onClose={onClose} variant="sheet" labelledBy={titleId}>
      <h2 id={titleId} className="modal__title">
        問題の一覧
      </h2>
      <p className="exam-grid__summary">
        答えた {exam.answeredCount()}問・未回答 {exam.unansweredCount()}問・見直す {exam.flaggedCount()}問
      </p>
      <p className="exam-grid__legend" aria-hidden="true">
        <span>✓ 答えた</span>
        <span>⚑ 見直す</span>
        <span>太い枠 いまの問題</span>
      </p>
      <ol className="exam-grid" aria-label="問題の番号">
        {exam.questionIds.map((id, index) => {
          const answered = exam.selections[index] !== null;
          const flagged = exam.flagged[index] === true;
          const current = index === exam.position;
          return (
            <li key={id}>
              <button
                type="button"
                className={`exam-grid__cell${answered ? ' exam-grid__cell--answered' : ''}${flagged ? ' exam-grid__cell--flagged' : ''}`}
                aria-label={gridCellLabel(index, answered, flagged)}
                aria-current={current ? 'step' : undefined}
                onClick={() => onSelect(index)}
              >
                <span className="exam-grid__number">{index + 1}</span>
                <span className="exam-grid__marks" aria-hidden="true">
                  {answered ? '✓' : ''}
                  {flagged ? '⚑' : ''}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="modal__actions">
        <button type="button" className="button button--secondary" onClick={onClose}>
          閉じる
        </button>
      </div>
    </Modal>
  );
}
