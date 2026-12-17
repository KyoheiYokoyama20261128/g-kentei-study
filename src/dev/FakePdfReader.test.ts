import { describe, expect, it, vi } from 'vitest';
import { FileReadError } from '../application/import/importErrors';
import { parseTextbook } from '../domain/textbook/TextbookParser';
import { validateTextbook } from '../domain/textbook/TextbookValidator';
import { FakePdfReader } from './FakePdfReader';

const bytes = (text: string) => new TextEncoder().encode(text).slice().buffer;

async function readAs(text: string, fileName = 'x.pdf') {
  const pages = await new FakePdfReader(0).readPages(bytes(text));
  const parsed = parseTextbook(pages, { fileName });
  return { parsed, report: parsed.subject === null ? null : validateTextbook(parsed, parsed.subject) };
}

describe('FakePdfReader（架空の教材を返す。開発・通しのテスト専用）', () => {
  it('fake:GK03 はその科目の全問合格の冊', async () => {
    const { report } = await readAs('fake:GK03');
    expect(report?.subject).toBe('GK03');
    expect(report?.isComplete()).toBe(true);
  });

  it('fake:GK02:problems は 0041 と 0107 が不合格の冊', async () => {
    const { report } = await readAs('fake:GK02:problems');
    expect(report?.questions).toHaveLength(148);
    expect(report?.problems).toEqual([
      { number: 41, kind: 'explanation-count' },
      { number: 107, kind: 'answer-mismatch' },
    ]);
  });

  it('fake:empty は問題が無い・fake:broken は開けない', async () => {
    const { report } = await readAs('fake:empty');
    expect(report?.canSave()).toBe(false);
    await expect(new FakePdfReader(0).readPages(bytes('fake:broken'))).rejects.toBeInstanceOf(FileReadError);
  });

  it('それ以外のファイルは、科目をファイル名から探す冊（無ければ科目が分からない）', async () => {
    expect((await readAs('', 'GK05.pdf')).report?.subject).toBe('GK05');
    expect((await readAs('%PDF-1.7', 'book.pdf')).report).toBeNull();
  });

  it('ページごとに進み具合を知らせ、中止できる', async () => {
    const onProgress = vi.fn();
    const pages = await new FakePdfReader(0).readPages(bytes('fake:GK01'), onProgress);
    expect(onProgress).toHaveBeenCalledTimes(pages.length);
    expect(onProgress).toHaveBeenLastCalledWith(pages.length, pages.length);

    const controller = new AbortController();
    const reading = new FakePdfReader(0).readPages(bytes('fake:GK01'), () => controller.abort(new Error('中止')), controller.signal);
    await expect(reading).rejects.toThrow('中止');
  });
});
