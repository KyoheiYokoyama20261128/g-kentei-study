import { describe, expect, it, vi } from 'vitest';
import { Question } from '../domain/question/Question';
import { QuestionId } from '../domain/question/QuestionId';
import type { QuestionRepository } from '../domain/question/QuestionRepository';
import type { SubjectCode } from '../domain/question/SubjectCode';
import { Textbook } from '../domain/question/Textbook';
import { fictionalQuestionModel } from './fictionalTextbook';

/** 架空の冊（numbers の問題だけ） */
export function fictionalBook(subject: SubjectCode, numbers: readonly number[], importedAt = new Date('2026-12-17T03:00:00.000Z')) {
  const questions = numbers.map((n) => fictionalQuestionModel(subject, n));
  const textbook = Textbook.create({ subject, questionCount: questions.length, importedAt, fileName: `${subject}.pdf`, problemCount: 150 - questions.length });
  return { textbook, questions };
}

const idsOf = (questions: readonly { id: QuestionId }[]) => questions.map((q) => q.id);

/** QuestionRepository の実装がみな満たすこと（IndexedDb・InMemory の両方で動かす） */
export function describeQuestionRepositoryContract(name: string, create: () => Promise<QuestionRepository> | QuestionRepository): void {
  describe(`${name}: QuestionRepository の約束`, () => {
    it('空なら問題も冊も無い', async () => {
      const repo = await create();
      expect(await repo.findAll()).toEqual([]);
      expect(await repo.listTextbooks()).toEqual([]);
      expect(await repo.findById(QuestionId.of('GK01', 1))).toBeNull();
    });

    it('1冊を保存すると、問題を科目 → 番号の順に返し、冊の情報も返す', async () => {
      const repo = await create();
      const gk02 = fictionalBook('GK02', [3, 1, 2]);
      const gk01 = fictionalBook('GK01', [2, 1]);
      await repo.saveTextbook(gk02.textbook, gk02.questions);
      await repo.saveTextbook(gk01.textbook, gk01.questions);
      expect(idsOf(await repo.findAll())).toEqual(['GK01-0001', 'GK01-0002', 'GK02-0001', 'GK02-0002', 'GK02-0003']);
      expect((await repo.listTextbooks()).map((t) => t.toSnapshot())).toEqual([gk01.textbook.toSnapshot(), gk02.textbook.toSnapshot()]);
      const found = await repo.findById(QuestionId.of('GK02', 3));
      expect(found?.toSnapshot()).toEqual(gk02.questions[0]!.toSnapshot());
    });

    it('findByIds は見つかった問題だけを返す', async () => {
      const repo = await create();
      const book = fictionalBook('GK03', [1, 2]);
      await repo.saveTextbook(book.textbook, book.questions);
      const found = await repo.findByIds([QuestionId.of('GK03', 2), QuestionId.of('GK03', 9), QuestionId.of('GK04', 1)]);
      expect([...found.keys()]).toEqual(['GK03-0002']);
    });

    it('取り込み直しは同じ ID の問題を置き換え、今回保存しなかった問題は前の版のまま残す', async () => {
      const repo = await create();
      const first = fictionalBook('GK02', [1, 2, 3], new Date('2026-12-01T00:00:00.000Z'));
      await repo.saveTextbook(first.textbook, first.questions);
      // 2回目は 2 が不合格（保存しない）。1 と 3 は問題文が変わった（架空の改訂）
      const revised = [first.questions[0]!, first.questions[2]!].map((q) => Question.create({ ...q.toSnapshot(), stem: `架空の改訂版の問題文${q.number}` }));
      const second = fictionalBook('GK02', [1, 3], new Date('2026-12-17T00:00:00.000Z'));
      await repo.saveTextbook(second.textbook, revised);
      const all = await repo.findAll();
      expect(idsOf(all)).toEqual(['GK02-0001', 'GK02-0002', 'GK02-0003']);
      expect(all.map((q) => q.stem)).toEqual(['架空の改訂版の問題文1', first.questions[1]!.stem, '架空の改訂版の問題文3']);
      const textbooks = await repo.listTextbooks();
      expect(textbooks).toHaveLength(1);
      expect(textbooks[0]!.toSnapshot()).toEqual(second.textbook.toSnapshot());
    });

    it('冊を消すと、その科目の問題と冊の情報だけを消す', async () => {
      const repo = await create();
      const gk01 = fictionalBook('GK01', [1, 2]);
      const gk02 = fictionalBook('GK02', [1]);
      await repo.saveTextbook(gk01.textbook, gk01.questions);
      await repo.saveTextbook(gk02.textbook, gk02.questions);
      await repo.deleteTextbook('GK01');
      expect(idsOf(await repo.findAll())).toEqual(['GK02-0001']);
      expect((await repo.listTextbooks()).map((t) => t.subject)).toEqual(['GK02']);
      await repo.deleteTextbook('GK05'); // 無い科目を消しても何も起きない
      expect(await repo.findAll()).toHaveLength(1);
    });

    it('冊と違う科目の問題・同じ ID の問題が2つあれば保存しない', async () => {
      const repo = await create();
      const book = fictionalBook('GK01', [1]);
      await expect(repo.saveTextbook(book.textbook, [fictionalQuestionModel('GK02', 1)])).rejects.toThrow('冊と違う科目');
      await expect(repo.saveTextbook(book.textbook, [book.questions[0]!, book.questions[0]!])).rejects.toThrow('同じ ID');
      expect(await repo.findAll()).toEqual([]);
      expect(await repo.listTextbooks()).toEqual([]);
    });

    it('保存・削除のたびに購読者に知らせ、購読をやめたら知らせない', async () => {
      const repo = await create();
      const listener = vi.fn();
      const unsubscribe = repo.subscribe(listener);
      const book = fictionalBook('GK06', [1]);
      await repo.saveTextbook(book.textbook, book.questions);
      expect(listener).toHaveBeenCalledTimes(1);
      await repo.deleteTextbook('GK06');
      expect(listener).toHaveBeenCalledTimes(2);
      unsubscribe();
      await repo.saveTextbook(book.textbook, book.questions);
      expect(listener).toHaveBeenCalledTimes(2);
    });

    it('返した配列を書き換えても、保存した中身は変わらない', async () => {
      const repo = await create();
      const book = fictionalBook('GK01', [1, 2]);
      await repo.saveTextbook(book.textbook, book.questions);
      const all = await repo.findAll();
      all.pop();
      expect(await repo.findAll()).toHaveLength(2);
    });
  });
}
