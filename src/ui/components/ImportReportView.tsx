import { useId, useState } from 'react';
import { SUBJECT_NAMES } from '../../config/subjects';
import { TEXTBOOK_SUBJECT_CODES, isSubjectCode, type SubjectCode } from '../../domain/question/SubjectCode';
import { errorMessage } from '../format/errorMessage';
import { bookIssueLines, countText, noteLines, pageCheckLines, problemLines, unsavableText } from '../format/importReport';
import type { ImportBook } from '../hooks/importBooks';

/** 一覧を最初に出す行の数（多ければ［残り n件を表示］） */
const FIRST_LINES = 10;

/** PDF の冊（追加問題ファイルは PackReportView） */
type TextbookBook = Exclude<ImportBook, { status: 'pack' | 'explanations' }>;

interface Props {
  book: TextbookBook;
  /** 同じ科目の冊がほかにもあれば、その科目と、この冊を保存するか */
  duplicate: { subject: SubjectCode; chosen: boolean } | null;
  onSubject: (subject: SubjectCode) => void;
  onPrefer: () => void;
  onRemove: () => void;
}

export type Verdict = 'reading' | 'complete' | 'partial' | 'unknown' | 'unsavable';

export const MARKS: Readonly<Record<Verdict, string>> = { reading: '…', complete: '✓', partial: '⚠', unknown: '？', unsavable: '✗' };

function verdictOf(book: TextbookBook): Verdict {
  if (book.status === 'waiting' || book.status === 'reading') return 'reading';
  if (book.status === 'failed') return 'unsavable';
  const report = book.draft.report;
  if (report === null) return 'unknown';
  if (!report.canSave()) return 'unsavable';
  return report.isComplete() ? 'complete' : 'partial';
}

/**
 * 取り込みの画面の冊ごとの結果（design.md 4.5・5.3 S6）。
 * 正誤は色だけでなく記号（✓ ⚠ ？ ✗）と文字でも示す。**問題点は番号と種類だけ**（教材の文は出さない）
 */
export function ImportReportView({ book, duplicate, onSubject, onPrefer, onRemove }: Props) {
  const titleId = useId();
  const selectId = useId();
  const verdict = verdictOf(book);
  const report = book.status === 'read' ? book.draft.report : null;
  const subject = report?.subject ?? null;

  return (
    <li className={`import-book import-book--${verdict}`} aria-labelledby={titleId}>
      <div className="import-book__head">
        <span className="import-book__mark" aria-hidden="true">
          {MARKS[verdict]}
        </span>
        <div className="import-book__heading">
          <h2 id={titleId} className="import-book__title">
            {subject !== null ? `${subject} ${SUBJECT_NAMES[subject]}` : book.fileName}
          </h2>
          {subject !== null && <p className="import-book__file">{book.fileName}</p>}
        </div>
        {book.status !== 'reading' && (
          <button type="button" className="text-button" onClick={onRemove} aria-label={`${book.fileName} を外す`}>
            外す
          </button>
        )}
      </div>

      {book.status === 'waiting' && <p className="import-book__status">解析を待っています</p>}
      {book.status === 'reading' && <p className="import-book__status">解析しています</p>}
      {book.status === 'failed' && <p className="import-book__status">{errorMessage(book.error)}</p>}

      {book.status === 'read' && report !== null && report.canSave() && (
        <p className="import-book__status">
          <span className="import-book__count">{countText(report)}</span>
          {report.isComplete() ? '（全問読めました）' : `（読めなかった${report.expectedCount - report.questions.length}問は保存しません）`}
        </p>
      )}
      {book.status === 'read' && report !== null && !report.canSave() && <p className="import-book__status">{unsavableText(report)}</p>}
      {book.status === 'read' && report === null && <p className="import-book__status">科目が分かりませんでした。科目を選んでください</p>}

      {book.status === 'read' && (
        <div className="import-book__subject">
          <label htmlFor={selectId}>{report === null ? '科目を選ぶ' : '科目'}</label>
          <select
            id={selectId}
            className="select"
            value={subject ?? ''}
            onChange={(e) => {
              if (isSubjectCode(e.target.value)) onSubject(e.target.value);
            }}
          >
            {subject === null && (
              <option value="" disabled>
                選んでください
              </option>
            )}
            {TEXTBOOK_SUBJECT_CODES.map((code) => (
              <option key={code} value={code}>
                {code} {SUBJECT_NAMES[code]}
              </option>
            ))}
          </select>
        </div>
      )}

      {duplicate !== null && (
        <div className="import-book__duplicate notice notice--warning">
          <p>同じ科目（{duplicate.subject}）が2冊あります。{duplicate.chosen ? 'この冊を保存します' : 'この冊は保存しません'}</p>
          {!duplicate.chosen && (
            <button type="button" className="button button--secondary" onClick={onPrefer}>
              こちらを保存する
            </button>
          )}
        </div>
      )}

      {report !== null && (
        <>
          <ReportLines
            label="読めなかった問題"
            lines={[...bookIssueLines(report.bookIssues), ...problemLines(report).map((l) => l.text)]}
          />
          <ReportLines label="参考（保存はできます）" lines={noteLines(report.notes)} muted />
        </>
      )}

      {book.status === 'read' && book.draft.parsed.pageChecks.length > 0 && (
        // 「正答：」の数が合わないときの調査用（数と字の種類だけ。スクリーンショットで相談できる。design.md 4.5）
        <details className="import-book__debug">
          <summary>調査用の情報（教材の文は含みません）</summary>
          <ul>
            {pageCheckLines(book.draft.parsed.pageChecks).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

/** 問題点の一覧（多ければ最初の FIRST_LINES 行と［残り n件を表示］） */
export function ReportLines({ label, lines, muted = false }: { label: string; lines: readonly string[]; muted?: boolean }) {
  const [all, setAll] = useState(false);
  if (lines.length === 0) return null;
  const shown = all ? lines : lines.slice(0, FIRST_LINES);
  return (
    <div className={`import-book__lines${muted ? ' import-book__lines--muted' : ''}`}>
      <p className="import-book__lines-label">{label}</p>
      <ul>
        {shown.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {shown.length < lines.length && (
        <button type="button" className="text-button" onClick={() => setAll(true)}>
          残り{lines.length - shown.length}件を表示
        </button>
      )}
    </div>
  );
}
