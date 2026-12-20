import type { EasyExplanationDraft } from '../../application/explanations/EasyExplanationService';
import type { ImportDraft, PackDraft } from '../../application/import/TextbookImportService';
import type { SubjectCode } from '../../domain/question/SubjectCode';

/**
 * 取り込みの画面（S6）で選んだ冊・追加問題ファイルの状態（画面の中だけ。保存はサービスが行う。design.md 4.1・4.5・4.8）。
 * 読むのは1つずつ順に（waiting → reading → read（PDF）/ pack（追加問題ファイル）/ explanations（やさしい解説ファイル。4.9）/ failed）
 */
export type ImportBook =
  | { readonly id: number; readonly fileName: string; readonly status: 'waiting' }
  | { readonly id: number; readonly fileName: string; readonly status: 'reading'; readonly page: number; readonly pages: number }
  | { readonly id: number; readonly fileName: string; readonly status: 'read'; readonly draft: ImportDraft }
  | { readonly id: number; readonly fileName: string; readonly status: 'pack'; readonly pack: PackDraft }
  | { readonly id: number; readonly fileName: string; readonly status: 'explanations'; readonly explanations: EasyExplanationDraft }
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
  /** 追加問題ファイルを読んで検証した */
  | { readonly type: 'pack'; readonly id: number; readonly pack: PackDraft }
  /** やさしい解説ファイルを読んで検証した */
  | { readonly type: 'explanations'; readonly id: number; readonly explanations: EasyExplanationDraft }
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
    case 'pack':
      return update(action.id, (b) => ({ id: b.id, fileName: b.fileName, status: 'pack', pack: action.pack }));
    case 'explanations':
      return update(action.id, (b) => ({ id: b.id, fileName: b.fileName, status: 'explanations', explanations: action.explanations }));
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

/** 保存できる追加問題ファイル（読めて、ファイルの問題点が無く、合格した問題が1問以上ある） */
function savablePacks(state: ImportState): Extract<ImportBook, { status: 'pack' }>[] {
  return state.books.flatMap((b) => (b.status === 'pack' && b.pack.report.canSave() ? [b] : []));
}

/**
 * 同じ記号か同じファイル（packId）の追加問題ファイルがほかにもあれば、その記号（無ければ null）。
 * どれを保存すればよいか分からないので、どちらも保存しない（外してもらう）
 */
export function packDuplicateOf(state: ImportState, id: number): string | null {
  const packs = savablePacks(state);
  const book = packs.find((b) => b.id === id);
  if (book === undefined) return null;
  const { code, packId } = book.pack.report;
  const same = packs.filter((b) => b.pack.report.code === code || b.pack.report.packId === packId);
  return same.length > 1 ? code : null;
}

/** 保存する追加問題ファイル（並びは選んだ順。重なっているものは入れない） */
export function chosenPacks(state: ImportState): PackDraft[] {
  return savablePacks(state).flatMap((b) => (packDuplicateOf(state, b.id) === null ? [b.pack] : []));
}

/** 保存するやさしい解説ファイル（読めて、ファイルの問題点が無く、合格したものが1件以上ある。並びは選んだ順。同じ問題は後のファイルが勝つ） */
export function chosenExplanations(state: ImportState): EasyExplanationDraft[] {
  return state.books.flatMap((b) => (b.status === 'explanations' && b.explanations.report.canSave() ? [b.explanations] : []));
}

/** 保存する冊・追加問題ファイルと問題の数・やさしい解説の数（ボタンの「2冊・追加1件・310問」「やさしい解説20問ぶん」） */
export function chosenCount(state: ImportState): { textbooks: number; packs: number; questions: number; explanations: number } {
  const drafts = chosenDrafts(state);
  const packs = chosenPacks(state);
  const explanationIds = new Set(chosenExplanations(state).flatMap((d) => d.report.explanations.map((e) => e.questionId)));
  return {
    textbooks: drafts.length,
    packs: packs.length,
    questions:
      drafts.reduce((sum, d) => sum + (d.report?.questions.length ?? 0), 0) + packs.reduce((sum, p) => sum + p.report.questions.length, 0),
    explanations: explanationIds.size,
  };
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

/** 読んでいる冊の進み具合（何冊目か・全部で何冊か・ページ。追加問題ファイルも1つと数える）。読んでいなければ null */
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
