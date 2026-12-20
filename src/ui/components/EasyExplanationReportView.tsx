import { useId } from 'react';
import { easyCountText, easyIssueText, easyProblemLines } from '../format/easyExplanationReport';
import type { ImportBook } from '../hooks/importBooks';
import { MARKS, ReportLines, type Verdict } from './ImportReportView';

interface Props {
  book: Extract<ImportBook, { status: 'explanations' }>;
  onRemove: () => void;
}

/**
 * 取り込みの画面のやさしい解説ファイルごとの結果（design.md 4.9・5.3 S6）。追加問題ファイル（PackReportView）と同じ形。
 * **問題点は問題 ID・何件目か・項目の名前と種類だけ**（教材の文は出さない）
 */
export function EasyExplanationReportView({ book, onRemove }: Props) {
  const titleId = useId();
  const { report } = book.explanations;
  const verdict: Verdict = !report.canSave() ? 'unsavable' : report.isComplete() ? 'complete' : 'partial';

  return (
    <li className={`import-book import-book--${verdict}`} aria-labelledby={titleId}>
      <div className="import-book__head">
        <span className="import-book__mark" aria-hidden="true">
          {MARKS[verdict]}
        </span>
        <div className="import-book__heading">
          <h2 id={titleId} className="import-book__title">
            {report.title ?? book.fileName}
          </h2>
          <p className="import-book__file">やさしい解説ファイル{report.title !== null && `・${book.fileName}`}</p>
        </div>
        <button type="button" className="text-button" onClick={onRemove} aria-label={`${book.fileName} を外す`}>
          外す
        </button>
      </div>

      {report.canSave() ? (
        <p className="import-book__status">
          <span className="import-book__count">{easyCountText(report)}</span>
          {report.isComplete() ? '（全件読めました）' : `（読めなかった${report.totalCount - report.explanations.length}件は保存しません）`}
        </p>
      ) : (
        <p className="import-book__status">保存できません</p>
      )}

      <ReportLines label="保存できない理由" lines={report.issues.map(easyIssueText)} />
      <ReportLines label="読めなかったやさしい解説" lines={easyProblemLines(report)} />
    </li>
  );
}
