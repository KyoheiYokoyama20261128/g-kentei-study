import { describe, expect, it } from 'vitest';
import { QuestionId } from '../question/QuestionId';
import { ValidationError } from '../shared/errors';
import { Bookmark } from './Bookmark';

const id = QuestionId.parse('GK02-0003');

describe('Bookmark', () => {
  it('印を付ける・外すと、そのときの時刻で作る（外しても残す）', () => {
    const on = Bookmark.create(id, true, new Date('2026-12-17T03:00:00Z'));
    const off = Bookmark.create(id, false, new Date('2026-12-17T04:00:00Z'));
    expect(on.toSnapshot()).toEqual({ questionId: id, bookmarked: true, updatedAt: new Date('2026-12-17T03:00:00Z') });
    expect(off.bookmarked).toBe(false);
  });

  it('保存した形から戻す。形が違えば ValidationError', () => {
    const snapshot = { questionId: id, bookmarked: true, updatedAt: new Date('2026-12-17T03:00:00Z') };
    expect(Bookmark.restore(snapshot).toSnapshot()).toEqual(snapshot);
    expect(() => Bookmark.restore({ ...snapshot, questionId: 'GK9-1' as QuestionId })).toThrow(ValidationError);
    expect(() => Bookmark.restore({ ...snapshot, bookmarked: 'yes' as unknown as boolean })).toThrow(ValidationError);
    expect(() => Bookmark.restore({ ...snapshot, updatedAt: new Date('x') })).toThrow(ValidationError);
  });

  it('時刻は写しを持つ（元の Date を書き換えても変わらない）', () => {
    const now = new Date('2026-12-17T03:00:00Z');
    const bookmark = Bookmark.create(id, true, now);
    now.setFullYear(2000);
    expect(bookmark.updatedAt.toISOString()).toBe('2026-12-17T03:00:00.000Z');
  });
});
