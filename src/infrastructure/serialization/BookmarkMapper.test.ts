import { describe, expect, it } from 'vitest';
import { Bookmark } from '../../domain/learning/Bookmark';
import { QuestionId } from '../../domain/question/QuestionId';
import { bookmarkFromRecord, bookmarkToRecord } from './BookmarkMapper';
import { CorruptDataError } from './errors';

const bookmark = Bookmark.create(QuestionId.parse('GK02-0003'), true, new Date('2026-12-17T03:04:05.000Z'));

describe('bookmarkToRecord / bookmarkFromRecord', () => {
  it('保存して読むと同じブックマークに戻る（設計どおりの欄・日時は UTC の ISO 8601）', () => {
    const record = bookmarkToRecord(bookmark);
    expect(record).toEqual({ questionId: 'GK02-0003', bookmarked: true, updatedAt: '2026-12-17T03:04:05.000Z' });
    expect(bookmarkFromRecord(structuredClone(record)).toSnapshot()).toEqual(bookmark.toSnapshot());
    expect(bookmarkFromRecord({ ...record, bookmarked: false }).bookmarked).toBe(false);
  });

  it.each([
    ['形が違う', 'x'],
    ['問題 ID の形が違う', { questionId: 'GK07-0001' }],
    ['印が真偽値でない', { bookmarked: 'true' }],
    ['日時が違う', { updatedAt: 'yesterday' }],
  ])('%s なら CorruptDataError', (_, change) => {
    const raw = typeof change === 'string' ? change : { ...bookmarkToRecord(bookmark), ...change };
    expect(() => bookmarkFromRecord(raw)).toThrow(CorruptDataError);
  });
});
