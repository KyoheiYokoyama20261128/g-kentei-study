import { useId } from 'react';
import { packCountText, packIssueText, packProblemLines, packTitle } from '../format/packReport';
import type { ImportBook } from '../hooks/importBooks';
import { MARKS, ReportLines, type Verdict } from './ImportReportView';

interface Props {
  book: Extract<ImportBook, { status: 'pack' }>;
  /** 同じ記号か同じファイルの追加問題ファイルがほかにもあれば、その記号（どちらも保存しない） */
  duplicate: string | null;
  onRemove: () => void;
}

/**
 * 取り込みの画面の追加問題ファイルごとの結果（design.md 4.8・5.3 S6）。冊の結果（ImportReportView）と同じ形で、
 * 正誤は色だけでなく記号（✓ ⚠ ✗）と文字でも示す。**問題点は ID・何問目か・項目の名前と種類だけ**（教材の文は出さない）
 */
export function PackReportView({ book, duplicate, onRemove }: Props) {
  const titleId = useId();
  const { report } = book.pack;
  const verdict: Verdict = !report.canSave() ? 'unsavable' : report.isComplete() ? 'complete' : 'partial';
  const title = packTitle(report);

  return (
    <li className={`import-book import-book--${verdict}`} aria-labelledby={titleId}>
      <div className="import-book__head">
        <span className="import-book__mark" aria-hidden="true">
          {MARKS[verdict]}
        </span>
        <div className="import-book__heading">
          <h2 id={titleId} className="import-book__title">
            {title ?? book.fileName}
          </h2>
          <p className="import-book__file">追加問題ファイル{title !== null && `・${book.fileName}`}</p>
        </div>
        <button type="button" className="text-button" onClick={onRemove} aria-label={`${book.fileName} を外す`}>
          外す
        </button>
      </div>

      {report.canSave() ? (
        <p className="import-book__status">
          <span className="import-book__count">{packCountText(report)}</span>
          {report.isComplete() ? '（全問読めました）' : `（読めなかった${report.totalCount - report.questions.length}問は保存しません）`}
        </p>
      ) : (
        <p className="import-book__status">保存できません</p>
      )}

      {duplicate !== null && (
        <div className="import-book__duplicate notice notice--warning">
          <p>同じ記号（{duplicate}）か同じファイルが2つあります。どちらも保存しないので、どちらかを外してください</p>
        </div>
      )}

      <ReportLines label="保存できない理由" lines={report.issues.map(packIssueText)} />
      <ReportLines label="読めなかった問題" lines={packProblemLines(report)} />
    </li>
  );
}
