import { describe, expect, it, vi } from 'vitest';
import { ImportedPack } from '../domain/question/ImportedPack';
import { Question } from '../domain/question/Question';
import { QuestionId } from '../domain/question/QuestionId';
import type { QuestionRepository } from '../domain/question/QuestionRepository';
import type { SubjectCode } from '../domain/question/SubjectCode';
import { Textbook } from '../domain/question/Textbook';
import { FICTIONAL_PACK_ID, fictionalAddedQuestionModel } from './fictionalPack';
import { fictionalQuestionModel } from './fictionalTextbook';

/** 架空の冊（numbers の問題だけ） */
export function fictionalBook(subject: SubjectCode, numbers: readonly number[], importedAt = new Date('2026-12-17T03:00:00.000Z')) {
  const questions = numbers.map((n) => fictionalQuestionModel(subject, n));
  const textbook = Textbook.create({ subject, questionCount: questions.length, importedAt, fileName: `${subject}.pdf`, problemCount: 150 - questions.length });
  return { textbook, questions };
}

const OTHER_PACK_ID = '0f3e9b1c-8a2d-4e5f-9b6a-1c2d3e4f5a6b';

/** 架空の追加問題ファイル（numbers の問題だけ。科目は GK01〜GK06 を順に） */
export function fictionalAddedPack(code: string, numbers: readonly number[], packId = FICTIONAL_PACK_ID, importedAt = new Date('2026-12-17T03:00:00.000Z')) {
  const subjects = ['GK01', 'GK02', 'GK03', 'GK04', 'GK05', 'GK06'] as const;
  const questions = numbers.map((n) => fictionalAddedQuestionModel(code, n, subjects[(n - 1) % subjects.length]!));
  const pack = ImportedPack.create({ packId, code, title: `架空の教科書 ${code}`, questionCount: questions.length, problemCount: 0, importedAt });
  return { pack, questions };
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

    describe('追加問題ファイル（design.md 4.8）', () => {
      it('保存すると、問題は教材の問題の後に記号 → 番号の順で返り、ファイルの情報は記号の数字の順', async () => {
        const repo = await create();
        const book = fictionalBook('GK02', [1]);
        const t10 = fictionalAddedPack('T10', [1], OTHER_PACK_ID);
        const t2 = fictionalAddedPack('T2', [2, 1]);
        await repo.saveTextbook(book.textbook, book.questions);
        await repo.savePack(t10.pack, t10.questions);
        await repo.savePack(t2.pack, t2.questions);
        expect(idsOf(await repo.findAll())).toEqual(['GK02-0001', 'T2-0001', 'T2-0002', 'T10-0001']);
        expect((await repo.listPacks()).map((p) => p.toSnapshot())).toEqual([t2.pack.toSnapshot(), t10.pack.toSnapshot()]);
        expect((await repo.findById(QuestionId.parse('T2-0002')))?.toSnapshot()).toEqual(t2.questions[0]!.toSnapshot());
        expect(await repo.listTextbooks()).toHaveLength(1);
      });

      it('同じファイルの取り込み直しは、そのファイルの問題をすべて置き換える（無くなった問題は消す。ほかのファイル・教材の問題は残す）', async () => {
        const repo = await create();
        const book = fictionalBook('GK01', [1]);
        const other = fictionalAddedPack('T2', [1], OTHER_PACK_ID);
        const first = fictionalAddedPack('T1', [1, 2, 3], FICTIONAL_PACK_ID, new Date('2026-12-01T00:00:00.000Z'));
        await repo.saveTextbook(book.textbook, book.questions);
        await repo.savePack(other.pack, other.questions);
        await repo.savePack(first.pack, first.questions);
        const revised = fictionalAddedPack('T1', [1, 4], FICTIONAL_PACK_ID, new Date('2026-12-17T00:00:00.000Z'));
        await repo.savePack(revised.pack, revised.questions);
        expect(idsOf(await repo.findAll())).toEqual(['GK01-0001', 'T1-0001', 'T1-0004', 'T2-0001']);
        expect((await repo.listPacks()).map((p) => [p.code, p.questionCount, p.importedAt.toISOString()])).toEqual([
          ['T1', 2, '2026-12-17T00:00:00.000Z'],
          ['T2', 1, '2026-12-17T03:00:00.000Z'],
        ]);
      });

      it('記号をほかのファイルが使っている・同じファイルを別の記号で取り込んでいたら、何も保存しない', async () => {
        const repo = await create();
        const t1 = fictionalAddedPack('T1', [1]);
        await repo.savePack(t1.pack, t1.questions);
        const listener = vi.fn();
        repo.subscribe(listener);
        const sameCode = fictionalAddedPack('T1', [2], OTHER_PACK_ID);
        await expect(repo.savePack(sameCode.pack, sameCode.questions)).rejects.toThrow('ほかの追加問題ファイル');
        const otherCode = fictionalAddedPack('T3', [1]);
        await expect(repo.savePack(otherCode.pack, otherCode.questions)).rejects.toThrow('記号 T1 で取り込み済み');
        expect(idsOf(await repo.findAll())).toEqual(['T1-0001']);
        expect((await repo.listPacks()).map((p) => p.packId)).toEqual([FICTIONAL_PACK_ID]);
        expect(listener).not.toHaveBeenCalled();
      });

      it('ほかの記号の問題・教材の問題・同じ ID の問題が2つあれば保存しない', async () => {
        const repo = await create();
        const t1 = fictionalAddedPack('T1', [1]);
        const t2 = fictionalAddedPack('T2', [1]);
        await expect(repo.savePack(t1.pack, t2.questions)).rejects.toThrow('記号 T1 の追加した問題ではない');
        await expect(repo.savePack(t1.pack, [fictionalQuestionModel('GK01', 1)])).rejects.toThrow('記号 T1 の追加した問題ではない');
        await expect(repo.savePack(t1.pack, [t1.questions[0]!, t1.questions[0]!])).rejects.toThrow('同じ ID');
        // 冊の保存にも追加した問題は混ぜない
        const book = fictionalBook('GK01', [1]);
        await expect(repo.saveTextbook(book.textbook, [fictionalAddedQuestionModel('T1', 1, 'GK01')])).rejects.toThrow('教材の問題ではない');
        expect(await repo.findAll()).toEqual([]);
        expect(await repo.listPacks()).toEqual([]);
      });

      it('ファイルを消すと、その問題と情報だけを消す。冊を消しても同じ科目の追加した問題は残る', async () => {
        const repo = await create();
        const book = fictionalBook('GK01', [1, 2]);
        const t1 = fictionalAddedPack('T1', [1, 7]); // どちらも GK01
        const t2 = fictionalAddedPack('T2', [1], OTHER_PACK_ID);
        await repo.saveTextbook(book.textbook, book.questions);
        await repo.savePack(t1.pack, t1.questions);
        await repo.savePack(t2.pack, t2.questions);
        await repo.deleteTextbook('GK01');
        expect(idsOf(await repo.findAll())).toEqual(['T1-0001', 'T1-0007', 'T2-0001']);
        const listener = vi.fn();
        repo.subscribe(listener);
        await repo.deletePack(FICTIONAL_PACK_ID);
        expect(idsOf(await repo.findAll())).toEqual(['T2-0001']);
        expect((await repo.listPacks()).map((p) => p.code)).toEqual(['T2']);
        expect(listener).toHaveBeenCalledTimes(1);
        await repo.deletePack(FICTIONAL_PACK_ID); // 無いファイルを消しても何も起きない
        expect(await repo.findAll()).toHaveLength(1);
      });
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
