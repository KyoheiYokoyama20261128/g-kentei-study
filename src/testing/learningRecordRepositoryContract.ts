import { describe, expect, it, vi } from 'vitest';
import { Bookmark } from '../domain/learning/Bookmark';
import type { LearningRecordRepository } from '../domain/learning/LearningRecordRepository';
import { answerTo } from './answers';
import { fictionalQuestionModel } from './fictionalTextbook';

const q1 = fictionalQuestionModel('GK01', 1);
const q2 = fictionalQuestionModel('GK02', 5);

/** LearningRecordRepository の実装がみな満たすこと（IndexedDb・InMemory の両方で動かす） */
export function describeLearningRecordRepositoryContract(
  name: string,
  create: () => Promise<LearningRecordRepository> | LearningRecordRepository,
): void {
  describe(`${name}: LearningRecordRepository の約束`, () => {
    it('空なら回答は無い', async () => {
      const repo = await create();
      expect(await repo.findAnswers()).toEqual([]);
      expect(await repo.findAnswersOf(q1.id)).toEqual([]);
      expect(await repo.findBookmarks()).toEqual([]);
      expect(await repo.takeSkippedCount()).toBe(0);
    });

    it('足した回答を時刻の順に返す（足した順ではなく）', async () => {
      const repo = await create();
      const later = answerTo(q1, { at: '2026-12-17T03:00:00.000Z', id: 'b', correct: false });
      const earlier = answerTo(q2, { at: '2026-12-16T03:00:00.000Z', id: 'a' });
      await repo.addAnswer(later);
      await repo.addAnswer(earlier);
      expect((await repo.findAnswers()).map((a) => a.toSnapshot())).toEqual([earlier.toSnapshot(), later.toSnapshot()]);
    });

    it('findAnswersOf はその問題の回答だけを時刻の順に返す', async () => {
      const repo = await create();
      await repo.addAnswer(answerTo(q1, { at: '2026-12-17T03:00:00.000Z', id: 'q1-2' }));
      await repo.addAnswer(answerTo(q2, { at: '2026-12-17T02:00:00.000Z', id: 'q2-1' }));
      await repo.addAnswer(answerTo(q1, { at: '2026-12-17T01:00:00.000Z', id: 'q1-1' }));
      expect((await repo.findAnswersOf(q1.id)).map((a) => a.id)).toEqual(['q1-1', 'q1-2']);
    });

    it('同じ ID の回答を2回足しても1つ（保存のやり直しで増えない）', async () => {
      const repo = await create();
      const answer = answerTo(q1, { at: '2026-12-17T03:00:00.000Z', id: 'same' });
      await repo.addAnswer(answer);
      await repo.addAnswer(answer);
      expect(await repo.findAnswers()).toHaveLength(1);
    });

    it('まとめて足すと、知らせるのは1回。同じ ID は置き換え、空なら何もしない', async () => {
      const repo = await create();
      const listener = vi.fn();
      repo.subscribe(listener);
      const first = answerTo(q1, { at: '2026-12-17T03:00:00.000Z', id: 'mock-1:1', mode: 'mock', sessionId: 'mock-1' });
      const second = answerTo(q1, { at: '2026-12-17T03:00:00.000Z', id: 'mock-1:2', mode: 'mock', sessionId: 'mock-1', correct: false });
      await repo.addAnswers([first, second]);
      expect(listener).toHaveBeenCalledTimes(1);
      await repo.addAnswers([first, second]);
      expect((await repo.findAnswers()).map((a) => a.id)).toEqual(['mock-1:1', 'mock-1:2']);
      await repo.addAnswers([]);
      expect(listener).toHaveBeenCalledTimes(2);
    });

    it('足すたびに購読者に知らせ、購読をやめたら知らせない', async () => {
      const repo = await create();
      const listener = vi.fn();
      const unsubscribe = repo.subscribe(listener);
      await repo.addAnswer(answerTo(q1, { at: '2026-12-17T03:00:00.000Z' }));
      expect(listener).toHaveBeenCalledTimes(1);
      unsubscribe();
      await repo.addAnswer(answerTo(q1, { at: '2026-12-17T04:00:00.000Z' }));
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('ブックマークは問題ごとに1つ（保存し直すと置き換え、外したものも残る）。問題 ID の順', async () => {
      const repo = await create();
      await repo.saveBookmark(Bookmark.create(q2.id, true, new Date('2026-12-17T03:00:00.000Z')));
      await repo.saveBookmark(Bookmark.create(q1.id, true, new Date('2026-12-17T03:00:00.000Z')));
      await repo.saveBookmark(Bookmark.create(q1.id, false, new Date('2026-12-17T04:00:00.000Z')));
      expect((await repo.findBookmarks()).map((b) => b.toSnapshot())).toEqual([
        { questionId: q1.id, bookmarked: false, updatedAt: new Date('2026-12-17T04:00:00.000Z') },
        { questionId: q2.id, bookmarked: true, updatedAt: new Date('2026-12-17T03:00:00.000Z') },
      ]);
    });

    it('ブックマークを保存するたびに購読者に知らせる', async () => {
      const repo = await create();
      const listener = vi.fn();
      repo.subscribe(listener);
      await repo.saveBookmark(Bookmark.create(q1.id, true, new Date('2026-12-17T03:00:00.000Z')));
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('replaceAll は回答とブックマークをすべて置き換え、購読者に知らせる', async () => {
      const repo = await create();
      await repo.addAnswer(answerTo(q1, { at: '2026-12-17T03:00:00.000Z', id: 'old' }));
      await repo.saveBookmark(Bookmark.create(q1.id, true, new Date('2026-12-17T03:00:00.000Z')));
      const listener = vi.fn();
      repo.subscribe(listener);
      const restored = [answerTo(q2, { at: '2026-12-16T03:00:00.000Z', id: 'new-2' }), answerTo(q2, { at: '2026-12-15T03:00:00.000Z', id: 'new-1' })];
      const bookmark = Bookmark.create(q2.id, false, new Date('2026-12-16T03:00:00.000Z'));
      await repo.replaceAll({ answers: restored, bookmarks: [bookmark] });
      expect(listener).toHaveBeenCalledTimes(1);
      expect((await repo.findAnswers()).map((a) => a.id)).toEqual(['new-1', 'new-2']);
      expect((await repo.findBookmarks()).map((b) => b.toSnapshot())).toEqual([bookmark.toSnapshot()]);
    });

    it('replaceAll に空を渡すと、回答もブックマークも無くなる', async () => {
      const repo = await create();
      await repo.addAnswer(answerTo(q1, { at: '2026-12-17T03:00:00.000Z' }));
      await repo.saveBookmark(Bookmark.create(q1.id, true, new Date('2026-12-17T03:00:00.000Z')));
      await repo.replaceAll({ answers: [], bookmarks: [] });
      expect(await repo.findAnswers()).toEqual([]);
      expect(await repo.findBookmarks()).toEqual([]);
    });

    it('返した配列を書き換えても、保存した中身は変わらない', async () => {
      const repo = await create();
      await repo.addAnswer(answerTo(q1, { at: '2026-12-17T03:00:00.000Z' }));
      (await repo.findAnswers()).pop();
      expect(await repo.findAnswers()).toHaveLength(1);
    });
  });
}
