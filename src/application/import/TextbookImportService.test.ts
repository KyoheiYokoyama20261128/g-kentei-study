import { describe, expect, it, vi } from 'vitest';
import { QuestionId } from '../../domain/question/QuestionId';
import type { PageText } from '../../domain/textbook/PageText';
import { InMemoryQuestionRepository } from '../../infrastructure/repository/InMemoryQuestionRepository';
import { FixedClock } from '../../testing/fakes';
import { fictionalTextbookPages, type FictionalTextbookOptions } from '../../testing/fictionalTextbook';
import { SerialExecutor } from '../SerialExecutor';
import type { PdfReader } from './PdfReader';
import { TextbookImportService, type ImportFile } from './TextbookImportService';

const NOW = new Date('2026-12-17T03:00:00.000Z');

/** テスト用のファイル: 中身は名前だけ（readerOf がその名前の架空の教材のページを返す） */
const file = (name: string): ImportFile => ({ name, data: new TextEncoder().encode(name).slice().buffer });

/** ファイルの名前ごとに、架空の教材のページを返す PdfReader */
function readerOf(books: Record<string, FictionalTextbookOptions>): PdfReader {
  return {
    readPages: async (data: ArrayBuffer, onProgress?: (page: number, pages: number) => void): Promise<PageText[]> => {
      const pages = fictionalTextbookPages(books[new TextDecoder().decode(data)] ?? {});
      pages.forEach((p) => onProgress?.(p.pageNumber, pages.length));
      return pages;
    },
  };
}

function setup(books: Record<string, FictionalTextbookOptions>) {
  const questions = new InMemoryQuestionRepository();
  const service = new TextbookImportService(readerOf(books), questions, new FixedClock(NOW), new SerialExecutor());
  return { service, questions };
}

describe('TextbookImportService.read', () => {
  it('読んで解析・検証する（保存はしない）。進み具合をそのまま知らせる', async () => {
    const { service, questions } = setup({ 'GK02.pdf': { subject: 'GK02' } });
    const onProgress = vi.fn();
    const draft = await service.read(file('GK02.pdf'), onProgress);
    expect(draft.fileName).toBe('GK02.pdf');
    expect(draft.report?.subject).toBe('GK02');
    expect(draft.report?.isComplete()).toBe(true);
    expect(onProgress).toHaveBeenLastCalledWith(76, 76);
    expect(await questions.findAll()).toEqual([]);
  });

  it('科目が分からなければ report は null。科目を選ぶと、その科目で検証する', async () => {
    const { service } = setup({ 'fictional.pdf': { subject: 'GK03', headerSubject: false } });
    const draft = await service.read(file('fictional.pdf'));
    expect(draft.report).toBeNull();
    const chosen = service.withSubject(draft, 'GK03');
    expect(chosen.report?.subject).toBe('GK03');
    expect(chosen.report?.questions[0]?.id).toBe('GK03-0001');
    // 見つけた科目を選び直すこともできる
    expect(service.withSubject(chosen, 'GK04').report?.questions[0]?.id).toBe('GK04-0001');
  });
});

describe('TextbookImportService.save', () => {
  it('合格した問題を冊ごとに保存し、冊の情報（今の時刻・ファイル名・保存しなかった数）も保存する', async () => {
    const { service, questions } = setup({ 'GK01.pdf': { subject: 'GK01' }, 'GK02.pdf': { subject: 'GK02', corrupt: { dropStem: [5], omitQuestion: [9] } } });
    const drafts = [await service.read(file('GK01.pdf')), await service.read(file('GK02.pdf'))];
    expect(await service.save(drafts)).toEqual({ textbooks: 2, questions: 298 });
    expect(await questions.findAll()).toHaveLength(298);
    expect(await questions.findById(QuestionId.of('GK02', 5))).toBeNull();
    expect((await service.listTextbooks()).map((t) => t.toSnapshot())).toEqual([
      { subject: 'GK01', questionCount: 150, importedAt: NOW, fileName: 'GK01.pdf', problemCount: 0 },
      { subject: 'GK02', questionCount: 148, importedAt: NOW, fileName: 'GK02.pdf', problemCount: 2 },
    ]);
  });

  it('取り込み直すと同じ ID の問題を置き換え、今回不合格の問題は前の版のまま残す', async () => {
    const { service, questions } = setup({ first: { subject: 'GK02' }, second: { subject: 'GK02', corrupt: { dropOverall: [7] } } });
    await service.save([await service.read(file('first'))]);
    await service.save([await service.read(file('second'))]);
    expect(await questions.findAll()).toHaveLength(150);
    expect(await questions.findById(QuestionId.of('GK02', 7))).not.toBeNull();
    expect((await service.listTextbooks())[0]).toMatchObject({ fileName: 'second', questionCount: 149, problemCount: 1 });
  });

  it('科目が決まっていない・保存できる問題が無い・同じ科目が2冊なら、何も保存しない', async () => {
    const { service, questions } = setup({
      'a.pdf': { subject: 'GK01' },
      'b.pdf': { subject: 'GK01' },
      'unknown.pdf': { headerSubject: false },
      'empty.pdf': { subject: 'GK05', count: 0 },
    });
    const a = await service.read(file('a.pdf'));
    const b = await service.read(file('b.pdf'));
    const unknown = await service.read(file('unknown.pdf'));
    const empty = await service.read(file('empty.pdf'));
    await expect(service.save([a, unknown])).rejects.toThrow('科目が決まっていない冊があります');
    await expect(service.save([a, empty])).rejects.toThrow('保存できる問題が無い冊があります');
    await expect(service.save([a, b])).rejects.toThrow('同じ科目の冊が2つあります（GK01）');
    expect(await questions.findAll()).toEqual([]);
    expect(await questions.listTextbooks()).toEqual([]);
  });

  it('冊を消すと、その科目の問題と冊の情報だけを消す', async () => {
    const { service, questions } = setup({ 'GK01.pdf': { subject: 'GK01' }, 'GK02.pdf': { subject: 'GK02' } });
    await service.save([await service.read(file('GK01.pdf')), await service.read(file('GK02.pdf'))]);
    await service.deleteTextbook('GK01');
    expect((await service.listTextbooks()).map((t) => t.subject)).toEqual(['GK02']);
    expect((await questions.findAll()).every((q) => q.subject === 'GK02')).toBe(true);
  });

  it('保存・削除を購読した画面に知らせる', async () => {
    const { service } = setup({ 'GK01.pdf': { subject: 'GK01' } });
    const listener = vi.fn();
    const unsubscribe = service.subscribe(listener);
    await service.save([await service.read(file('GK01.pdf'))]);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    await service.deleteTextbook('GK01');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
