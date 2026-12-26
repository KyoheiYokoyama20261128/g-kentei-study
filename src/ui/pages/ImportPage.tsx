import { useEffect, useId, useReducer, useRef, useState, type MouseEvent } from 'react';
import { useNavigate } from 'react-router';
import { CERTIFICATIONS } from '../../config/certifications';
import { detectJsonFileKind } from '../../domain/question/easyExplanationFile';
import { isPackFileName } from '../../domain/question/questionPack';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import { BottomActionBar } from '../components/BottomActionBar';
import { EasyExplanationReportView } from '../components/EasyExplanationReportView';
import { ImportReportView } from '../components/ImportReportView';
import { PackReportView } from '../components/PackReportView';
import { PageHeader } from '../components/PageHeader';
import { errorMessage } from '../format/errorMessage';
import { progressText, saveLabel } from '../format/importReport';
import {
  chosenCount,
  chosenDrafts,
  chosenExplanations,
  chosenPacks,
  duplicateOf,
  importReducer,
  INITIAL_IMPORT_STATE,
  packDuplicateOf,
  readingProgress,
  type ImportBook,
} from '../hooks/importBooks';
import type { NavState } from '../navigation';
import { useServices } from '../ServiceContext';

/** オフラインで「PDF を選ぶ」を押したとき（pdf.js はオフライン用のキャッシュに入れないので。design.md 4.1） */
const OFFLINE_MESSAGE = '取り込みにはインターネット接続が必要です（教材は送信しません）';

/**
 * S6 教材の取り込み（design.md 4.1・4.5・4.8・5.3）。
 * PDF・追加問題ファイルを選ぶ（複数可）→ 1つずつ順に、この端末の中で解析・検証 → 冊・ファイルごとの結果 → 保存してホームへ。
 * 教材の PDF が無い資格（情報セキュリティマネジメント試験）では、PDF の欄を出さない（PR 35）。
 * 画面を離れたら解析を中止する（保存の前なら何も変わらない）
 */
export function ImportPage() {
  const { certification, textbookImport, easyExplanations } = useServices();
  const usesPdf = CERTIFICATIONS[certification].material === 'textbook';
  const navigate = useNavigate();
  const [state, dispatch] = useReducer(importReducer, INITIAL_IMPORT_STATE);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const inputId = useId();
  const packInputId = useId();

  // 読む順番待ちの冊（1冊ずつ順に読む。メモリを使いすぎないよう並行にしない）
  const files = useRef(new Map<number, File>());
  const queue = useRef<number[]>([]);
  const running = useRef(false);
  const nextId = useRef(1);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    const current = new AbortController();
    const waiting = files.current;
    controller.current = current;
    return () => {
      // 画面を離れたら解析を中止する
      current.abort(new DOMException('取り込みの画面を離れました', 'AbortError'));
      queue.current = [];
      waiting.clear();
    };
  }, []);

  const readQueue = async () => {
    if (running.current) return;
    running.current = true;
    try {
      for (let id = queue.current.shift(); id !== undefined; id = queue.current.shift()) {
        const file = files.current.get(id);
        const signal = controller.current?.signal;
        if (file === undefined || signal === undefined || signal.aborted) continue;
        const bookId = id;
        dispatch({ type: 'progress', id: bookId, page: 0, pages: 0 });
        try {
          if (isPackFileName(file.name)) {
            // 追加問題ファイル・やさしい解説ファイル（JSON。中の format で分ける。pdf.js は使わないのでオフラインでも読める）
            const text = await file.text();
            if (detectJsonFileKind(text) === 'explanations') {
              const explanations = await easyExplanations.read({ name: file.name, text });
              if (signal.aborted) return;
              dispatch({ type: 'explanations', id: bookId, explanations });
              continue;
            }
            const pack = await textbookImport.readPack({ name: file.name, text });
            if (signal.aborted) return;
            dispatch({ type: 'pack', id: bookId, pack });
            continue;
          }
          const data = await file.arrayBuffer();
          const draft = await textbookImport.read(
            { name: file.name, data },
            (page, pages) => dispatch({ type: 'progress', id: bookId, page, pages }),
            signal,
          );
          dispatch({ type: 'read', id: bookId, draft });
        } catch (error) {
          if (signal.aborted) return;
          dispatch({ type: 'failed', id: bookId, error });
        } finally {
          files.current.delete(bookId);
        }
      }
    } finally {
      running.current = false;
    }
  };

  // ファイルを選ぶ欄は、iPhone で確実に開けるよう label で開く（mochimono-check と同じ）。オフラインなら開かずに知らせる
  const choose = (event: MouseEvent<HTMLLabelElement>) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      event.preventDefault();
      setNotice(OFFLINE_MESSAGE);
      return;
    }
    setNotice(null);
  };

  const addFiles = (list: FileList | null) => {
    const chosen = [...(list ?? [])];
    if (chosen.length === 0) return;
    const books = chosen.map((file) => {
      const id = nextId.current++;
      files.current.set(id, file);
      queue.current.push(id);
      return { id, fileName: file.name };
    });
    dispatch({ type: 'add', books });
    setSaveError(null);
    void readQueue();
  };

  const changeSubject = (book: ImportBook, subject: SubjectCode) => {
    if (book.status !== 'read') return;
    dispatch({ type: 'subject', id: book.id, draft: textbookImport.withSubject(book.draft, subject) });
  };

  const remove = (id: number) => {
    queue.current = queue.current.filter((q) => q !== id);
    files.current.delete(id);
    dispatch({ type: 'remove', id });
  };

  const progress = readingProgress(state);
  const count = chosenCount(state);
  const canSave = progress === null && (count.textbooks > 0 || count.packs > 0 || count.explanations > 0) && !saving;

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const drafts = chosenDrafts(state);
      const packs = chosenPacks(state);
      // 問題を先に保存する（やさしい解説の正答の記号の確かめは、読んだときの問題で済んでいる）
      const saved =
        drafts.length > 0 || packs.length > 0 ? await textbookImport.save(drafts, packs) : { textbooks: 0, packs: 0, questions: 0 };
      const explanations = await easyExplanations.save(chosenExplanations(state));
      void navigate('/', { replace: true, state: { imported: { ...saved, explanations } } satisfies NavState });
    } catch (error) {
      setSaveError(errorMessage(error));
      setSaving(false);
    }
  };

  return (
    <div className={`page${state.books.length > 0 ? ' page--with-bar' : ''}`}>
      <PageHeader title={usesPdf ? '教材の取り込み' : '問題の取り込み'} back={{ parent: '/settings', label: '戻る' }} />
      <main className="page__content">
        {usesPdf ? (
          <>
            <p>教材の PDF を選んでください（複数可）。解析はこの端末の中だけで行い、教材はどこにも送りません。</p>
            <label htmlFor={inputId} className="button button--secondary button--block" onClick={choose}>
              PDF を選ぶ
            </label>
            <input
              id={inputId}
              className="visually-hidden"
              type="file"
              accept="application/pdf,.pdf"
              multiple
              onChange={(e) => {
                addFiles(e.currentTarget.files);
                // 同じファイルをもう一度選べるように
                e.currentTarget.value = '';
              }}
            />
            <p className="import-pack-note">追加問題ファイル（.gkq.json）・やさしい解説ファイル（.gke.json）も、ここで取り込めます。</p>
          </>
        ) : (
          <p>
            {CERTIFICATIONS[certification].name}の追加問題ファイル（.gkq.json）と、やさしい解説ファイル（.gke.json）を選んでください（複数可）。中身はこの端末の中だけで読み、どこにも送りません。
          </p>
        )}
        <label htmlFor={packInputId} className="button button--secondary button--block" onClick={() => setNotice(null)}>
          追加問題・やさしい解説のファイルを選ぶ
        </label>
        <input
          id={packInputId}
          className="visually-hidden"
          type="file"
          // accept は指定しない（iOS の「ファイル」では .json を指定すると JSON ファイルが選べなくなるため。バックアップの読み込みと同じ）
          multiple
          onChange={(e) => {
            addFiles(e.currentTarget.files);
            e.currentTarget.value = '';
          }}
        />
        {notice && (
          <p className="notice notice--warning" role="alert">
            {notice}
          </p>
        )}
        {progress !== null && (
          <div className="import-progress" role="status">
            <p>{progressText(progress.book, progress.books, progress.page, progress.pages)}</p>
            <progress max={Math.max(progress.pages, 1)} value={progress.page} aria-hidden="true" />
          </div>
        )}
        {state.books.length > 0 && (
          <ul className="import-books" aria-label="選んだ教材">
            {state.books.map((book) =>
              book.status === 'explanations' ? (
                <EasyExplanationReportView key={book.id} book={book} onRemove={() => remove(book.id)} />
              ) : book.status === 'pack' ? (
                <PackReportView key={book.id} book={book} duplicate={packDuplicateOf(state, book.id)} onRemove={() => remove(book.id)} />
              ) : (
                <ImportReportView
                  key={book.id}
                  book={book}
                  duplicate={duplicateOf(state, book.id)}
                  onSubject={(subject) => changeSubject(book, subject)}
                  onPrefer={() => dispatch({ type: 'prefer', id: book.id })}
                  onRemove={() => remove(book.id)}
                />
              ),
            )}
          </ul>
        )}
        {saveError && (
          <p className="form-error form-error--block" role="alert">
            {saveError}
          </p>
        )}
      </main>
      {state.books.length > 0 && (
        <BottomActionBar>
          <button type="button" className="button button--primary" disabled={!canSave} onClick={() => void save()}>
            {saving ? '保存しています' : saveLabel(count, progress !== null)}
          </button>
        </BottomActionBar>
      )}
    </div>
  );
}
