import { describe, expect, it, vi } from 'vitest';
import type { MockExamRepository } from '../domain/exam/MockExamRepository';
import { QuestionId } from '../domain/question/QuestionId';
import { mockExamOf } from './mockExams';

const ids = [QuestionId.of('GK01', 1), QuestionId.of('GK03', 2)];
const at = (hour: number) => new Date(Date.UTC(2026, 11, 17, hour));
const noQuestions = new Map();

/** MockExamRepository の実装がみな満たすこと（IndexedDb・InMemory の両方で動かす） */
export function describeMockExamRepositoryContract(name: string, create: () => Promise<MockExamRepository> | MockExamRepository): void {
  describe(`${name}: MockExamRepository の約束`, () => {
    it('空なら途中の模試も終わった模試も無い', async () => {
      const repo = await create();
      expect(await repo.findActive()).toBeNull();
      expect(await repo.findById('nothing')).toBeNull();
      expect(await repo.findFinished()).toEqual([]);
      expect(await repo.takeSkippedCount()).toBe(0);
    });

    it('保存した模試を ID で読め、途中なら findActive で返す', async () => {
      const repo = await create();
      const exam = mockExamOf('m1', ids, at(1)).select('c', at(1)).toggleFlag(at(1));
      await repo.save(exam);
      expect((await repo.findById('m1'))?.toSnapshot()).toEqual(exam.toSnapshot());
      expect((await repo.findActive())?.toSnapshot()).toEqual(exam.toSnapshot());
      expect(await repo.findFinished()).toEqual([]);
    });

    it('同じ ID で保存し直すと置き換え、終わったら findActive には出ず findFinished に出る', async () => {
      const repo = await create();
      const exam = mockExamOf('m1', ids, at(1));
      await repo.save(exam);
      const finished = exam.finish(new Date(at(1).getTime() + 60_000), 0, noQuestions);
      await repo.save(finished);
      expect(await repo.findActive()).toBeNull();
      expect((await repo.findById('m1'))?.isFinished()).toBe(true);
      expect((await repo.findFinished()).map((e) => e.id)).toEqual(['m1']);
    });

    it('途中の模試が2つあれば最後に更新したもの。終わった模試は終わった日時の新しい順', async () => {
      const repo = await create();
      await repo.save(mockExamOf('newer', ids, at(5)));
      await repo.save(mockExamOf('older', ids, at(1)));
      expect((await repo.findActive())?.id).toBe('newer');
      const finishAt = (id: string, hour: number) => mockExamOf(id, ids, at(hour)).finish(new Date(at(hour).getTime() + 60_000), 0, noQuestions);
      await repo.save(finishAt('f1', 1));
      await repo.save(finishAt('f3', 6));
      await repo.save(finishAt('f2', 4));
      expect((await repo.findFinished()).map((e) => e.id)).toEqual(['f3', 'f2', 'f1']);
    });

    it('保存のたびに購読者に知らせ、購読をやめたら知らせない', async () => {
      const repo = await create();
      const listener = vi.fn();
      const unsubscribe = repo.subscribe(listener);
      await repo.save(mockExamOf('m1', ids, at(1)));
      expect(listener).toHaveBeenCalledTimes(1);
      unsubscribe();
      await repo.save(mockExamOf('m2', ids, at(1)));
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });
}
