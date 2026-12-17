import { describe, expect, it, vi } from 'vitest';
import { QuestionId } from '../domain/question/QuestionId';
import type { QuizSessionRepository } from '../domain/quiz/QuizSessionRepository';
import { sessionOf } from './quizSessions';

const ids = [QuestionId.of('GK01', 1), QuestionId.of('GK01', 2)];
const at = (hour: number) => new Date(Date.UTC(2026, 11, 17, hour));

/** QuizSessionRepository の実装がみな満たすこと（IndexedDb・InMemory の両方で動かす） */
export function describeQuizSessionRepositoryContract(
  name: string,
  create: () => Promise<QuizSessionRepository> | QuizSessionRepository,
): void {
  describe(`${name}: QuizSessionRepository の約束`, () => {
    it('空なら途中の演習は無い', async () => {
      const repo = await create();
      expect(await repo.findActive()).toBeNull();
      expect(await repo.findById('nothing')).toBeNull();
      expect(await repo.takeSkippedCount()).toBe(0);
    });

    it('保存したセッションを ID で読め、途中なら findActive で返す', async () => {
      const repo = await create();
      const session = sessionOf('s1', ids, at(1)).skip(at(2));
      await repo.save(session);
      expect((await repo.findById('s1'))?.toSnapshot()).toEqual(session.toSnapshot());
      expect((await repo.findActive())?.toSnapshot()).toEqual(session.toSnapshot());
    });

    it('同じ ID で保存し直すと置き換え、終わったら findActive には出ない', async () => {
      const repo = await create();
      const session = sessionOf('s1', ids, at(1));
      await repo.save(session);
      const finished = session.finish(at(3));
      await repo.save(finished);
      expect(await repo.findActive()).toBeNull();
      expect((await repo.findById('s1'))?.isFinished()).toBe(true);
    });

    it('途中の演習が2つあれば、最後に更新したもの', async () => {
      const repo = await create();
      await repo.save(sessionOf('newer', ids, at(5)));
      await repo.save(sessionOf('older', ids, at(1)));
      expect((await repo.findActive())?.id).toBe('newer');
    });

    it('prune は終わった演習を新しい順に keep 件だけ残し、途中の演習は消さない', async () => {
      const repo = await create();
      await repo.save(sessionOf('f1', ids, at(1)).finish(at(2)));
      await repo.save(sessionOf('f3', ids, at(1)).finish(at(6)));
      await repo.save(sessionOf('f2', ids, at(1)).finish(at(4)));
      await repo.save(sessionOf('active', ids, at(0)));
      await repo.prune(2);
      expect(await repo.findById('f1')).toBeNull();
      expect(await repo.findById('f2')).not.toBeNull();
      expect(await repo.findById('f3')).not.toBeNull();
      expect((await repo.findActive())?.id).toBe('active');
    });

    it('保存・整理のたびに購読者に知らせ、購読をやめたら知らせない', async () => {
      const repo = await create();
      const listener = vi.fn();
      const unsubscribe = repo.subscribe(listener);
      await repo.save(sessionOf('s1', ids, at(1)));
      expect(listener).toHaveBeenCalledTimes(1);
      await repo.prune(0);
      expect(listener).toHaveBeenCalledTimes(2);
      unsubscribe();
      await repo.save(sessionOf('s2', ids, at(1)));
      expect(listener).toHaveBeenCalledTimes(2);
    });
  });
}
