import type { ImportDraft } from '../../application/import/TextbookImportService';
import type { SubjectCode } from '../../domain/question/SubjectCode';

/**
 * 取り込みの画面（S6）で選んだ冊の状態（画面の中だけ。保存はサービスが行う。design.md 4.1・4.5）。
 * 読むのは1冊ずつ順に（waiting → reading → read / failed）
 */
export type ImportBook =
  | { readonly id: number; readonly fileName: string; readonly status: 'waiting' }
  | { readonly id: number; readonly fileName: string; readonly status: 'reading'; readonly page: number; readonly pages: number }
  | { readonly id: number; readonly fileName: string; readonly status: 'read'; readonly draft: ImportDraft }
  | { readonly id: number; readonly fileName: string; readonly status: 'failed'; readonly error: unknown };

export interface ImportState {
  readonly books: readonly ImportBook[];
  /** 同じ科目の冊が2つ以上あるとき、保存する冊（無ければ先に選んだ冊。design.md 4.5） */
  readonly preferred: Readonly<Partial<Record<SubjectCode, number>>>;
}

export type ImportAction =
  | { readonly type: 'add'; readonly books: readonly { id: number; fileName: string }[] }
  | { readonly type: 'progress'; readonly id: number; readonly page: number; readonly pages: number }
  | { readonly type: 'read'; readonly id: number; readonly draft: ImportDraft }
  | { readonly type: 'failed'; readonly id: number; readonly error: unknown }
  /** 科目を選んだ・選び直した（draft は選んだ科目で検証し直したもの） */
  | { readonly type: 'subject'; readonly id: number; readonly draft: ImportDraft }
  /** 同じ科目の冊のうち、この冊を保存する */
  | { readonly type: 'prefer'; readonly id: number }
  | { readonly type: 'remove'; readonly id: number };

export const INITIAL_IMPORT_STATE: ImportState = { books: [], preferred: {} };

export function importReducer(state: ImportState, action: ImportAction): ImportState {
  const update = (id: number, change: (book: ImportBook) => ImportBook): ImportState => ({
    ...state,
    books: state.books.map((b) => (b.id === id ? change(b) : b)),
  });
  switch (action.type) {
    case 'add':
      return { ...state, books: [...state.books, ...action.books.map((b) => ({ ...b, status: 'waiting' as const }))] };
    case 'progress':
      return update(action.id, (b) => ({ id: b.id, fileName: b.fileName, status: 'reading', page: action.page, pages: action.pages }));
    case 'read':
    case 'subject':
      return update(action.id, (b) => ({ id: b.id, fileName: b.fileName, status: 'read', draft: action.draft }));
    case 'failed':
      return update(action.id, (b) => ({ id: b.id, fileName: b.fileName, status: 'failed', error: action.error }));
    case 'prefer': {
      const subject = subjectOf(state.books.find((b) => b.id === action.id));
      return subject === null ? state : { ...state, preferred: { ...state.preferred, [subject]: action.id } };
    }
    case 'remove':
      return { ...state, books: state.books.filter((b) => b.id !== action.id) };
  }
}

/** 読めて科目が決まった冊の科目（それ以外は null） */
function subjectOf(book: ImportBook | undefined): SubjectCode | null {
  return book?.status === 'read' ? (book.draft.report?.subject ?? null) : null;
}

/** 保存できる冊（読めて・科目が決まって・合格した問題が1問以上ある） */
function isSavable(book: ImportBook): book is Extract<ImportBook, { status: 'read' }> {
  return book.status === 'read' && book.draft.report !== null && book.draft.report.canSave();
}

/** 科目ごとの保存する冊（同じ科目が2冊以上なら、選んだ冊か、先に選んだ冊） */
function chosenBySubject(state: ImportState): Map<SubjectCode, number> {
  const chosen = new Map<SubjectCode, number>();
  for (const book of state.books.filter(isSavable)) {
    const subject = book.draft.report!.subject;
    if (!chosen.has(subject)) chosen.set(subject, book.id);
  }
  for (const subject of chosen.keys()) {
    const preferred = state.preferred[subject];
    if (preferred !== undefined && state.books.some((b) => b.id === preferred && isSavable(b) && b.draft.report!.subject === subject)) {
      chosen.set(subject, preferred);
    }
  }
  return chosen;
}

/** 保存する冊（並びは選んだ順） */
export function chosenDrafts(state: ImportState): ImportDraft[] {
  const chosen = new Set(chosenBySubject(state).values());
  return state.books.flatMap((b) => (isSavable(b) && chosen.has(b.id) ? [b.draft] : []));
}

/** 保存する冊と問題の数（ボタンの「2冊・298問」） */
export function chosenCount(state: ImportState): { textbooks: number; questions: number } {
  const drafts = chosenDrafts(state);
  return { textbooks: drafts.length, questions: drafts.reduce((sum, d) => sum + (d.report?.questions.length ?? 0), 0) };
}

/** 同じ科目の冊がほかにもあれば、その科目と、この冊を保存するか（無ければ null） */
export function duplicateOf(state: ImportState, id: number): { subject: SubjectCode; chosen: boolean } | null {
  const book = state.books.find((b) => b.id === id);
  if (book === undefined || !isSavable(book)) return null;
  const subject = book.draft.report!.subject;
  const same = state.books.filter((b) => isSavable(b) && b.draft.report!.subject === subject);
  if (same.length < 2) return null;
  return { subject, chosen: chosenBySubject(state).get(subject) === id };
}

/** 読んでいる冊の進み具合（何冊目か・全部で何冊か・ページ）。読んでいなければ null */
export function readingProgress(state: ImportState): { book: number; books: number; page: number; pages: number } | null {
  const index = state.books.findIndex((b) => b.status === 'reading' || b.status === 'waiting');
  if (index < 0) return null;
  const book = state.books[index]!;
  return {
    book: index + 1,
    books: state.books.length,
    page: book.status === 'reading' ? book.page : 0,
    pages: book.status === 'reading' ? book.pages : 0,
  };
}
