import { Bookmark } from '../../domain/learning/Bookmark';
import type { QuestionId } from '../../domain/question/QuestionId';
import { CorruptDataError } from './errors';
import { asCorrupt, isRecord, parseDate, requireBoolean, requireString } from './fieldReaders';

/** IndexedDB の bookmarks のレコード（版1。design.md 3.3）。問題 ID・真偽値・時刻だけで、教材の文を持たない */
export interface BookmarkRecord {
  readonly questionId: string;
  readonly bookmarked: boolean;
  readonly updatedAt: string;
}

export function bookmarkToRecord(bookmark: Bookmark): BookmarkRecord {
  return { questionId: bookmark.questionId, bookmarked: bookmark.bookmarked, updatedAt: bookmark.updatedAt.toISOString() };
}

/** レコード → ブックマーク。形が違えば CorruptDataError（文言は項目の名前だけ） */
export function bookmarkFromRecord(raw: unknown): Bookmark {
  if (!isRecord(raw)) throw new CorruptDataError('bookmark の形式が不正です');
  const path = 'bookmark';
  const snapshot = {
    questionId: requireString(raw, 'questionId', path) as QuestionId,
    bookmarked: requireBoolean(raw, 'bookmarked', path),
    updatedAt: parseDate(raw, 'updatedAt', path),
  };
  return asCorrupt(path, () => Bookmark.restore(snapshot));
}
