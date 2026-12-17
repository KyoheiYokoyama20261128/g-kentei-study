import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { FileReadError, PdfLibraryLoadError } from '../../application/import/importErrors';
import { parseTextbook } from '../../domain/textbook/TextbookParser';
import { validateTextbook } from '../../domain/textbook/TextbookValidator';
import { charWidth, fictionalTextbookPages } from '../../testing/fictionalTextbook';
import { minimalPdf, type PdfPage, type PdfText } from '../../testing/minimalPdf';
import { PdfJsReader, type PdfJsLibrary } from './PdfJsReader';

/**
 * 本物の pdf.js（Node 用の legacy 版）で、テストの中で作った小さな PDF を読む（design.md 4.2・4.7）。
 * PDF はメモリの中で作り、ファイルにしない。中身はすべて架空の文字
 */
const ASSETS = `${join(process.cwd(), 'node_modules', 'pdfjs-dist')}/`;
const loadLegacy = () => import('pdfjs-dist/legacy/build/pdf.mjs') as unknown as Promise<PdfJsLibrary>;
const reader = (load: () => Promise<PdfJsLibrary> = loadLegacy) => new PdfJsReader(ASSETS, load);
/** 架空の教材と同じ文字の幅（文字の大きさを 1000 として） */
const glyphWidth = (char: string) => charWidth(char, 1000);
const bufferOf = (bytes: Uint8Array): ArrayBuffer => bytes.slice().buffer;

const TEXTS: PdfText[] = [
  { text: '0001', x: 40, y: 70, size: 10 },
  { text: '架空の大分類A > 架空の小分類A-1', x: 80, y: 64, size: 10 },
  { text: '正答：ウ', x: 400, y: 70, size: 9 },
];
const page = (rotate: 0 | 90 = 0, texts: readonly PdfText[] = TEXTS): PdfPage => ({ width: 842, height: 595, rotate, texts });

/** 比べやすいよう小数を丸める */
const rounded = <T extends object>(fragments: readonly T[]) =>
  fragments.map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 100) / 100 : v])));

describe('PdfJsReader（pdf.js で作った PDF を読む）', () => {
  it('ページの大きさと、左上が原点・y 下向き・pt の断片を返す', async () => {
    const [read] = await reader().readPages(bufferOf(minimalPdf([page()], { glyphWidth })));
    expect(read).toMatchObject({ pageNumber: 1, width: 842, height: 595 });
    expect(rounded(read!.fragments)).toEqual([
      { text: '0001', x: 40, y: 70, width: 22, height: 10 },
      { text: '架空の大分類A > 架空の小分類A-1', x: 80, y: 64, width: 153.5, height: 10 },
      { text: '正答：ウ', x: 400, y: 70, width: 36, height: 9 },
    ]);
  });

  it('縦長の紙を90度回したページでも、表示の向きの座標になる', async () => {
    const [plain, rotated] = await reader().readPages(bufferOf(minimalPdf([page(0), page(90)], { glyphWidth })));
    expect(rotated).toMatchObject({ width: 842, height: 595 });
    expect(rounded(rotated!.fragments)).toEqual(rounded(plain!.fragments));
  });

  it('日本語の既定の対応表（cmaps）を使う PDF も読める', async () => {
    const [read] = await reader().readPages(bufferOf(minimalPdf([page(0, [{ text: '正答：ア', x: 400, y: 100, size: 9 }])], { encoding: 'unijis' })));
    expect(rounded(read!.fragments)).toEqual([{ text: '正答：ア', x: 400, y: 100, width: 36, height: 9 }]);
  });

  it('1ページ読むごとに進み具合を知らせる', async () => {
    const onProgress = vi.fn();
    const pages = await reader().readPages(bufferOf(minimalPdf([page(), page(), page()])), onProgress);
    expect(pages.map((p) => p.pageNumber)).toEqual([1, 2, 3]);
    expect(onProgress.mock.calls).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });

  it('同じデータをもう一度読める（渡したデータを壊さない）', async () => {
    const data = bufferOf(minimalPdf([page()]));
    await reader().readPages(data);
    expect(data.byteLength).toBeGreaterThan(0);
    expect(await reader().readPages(data)).toHaveLength(1);
  });
});

describe('PdfJsReader の中止', () => {
  it('読んでいる途中で中止すると、残りのページを読まずに signal.reason で止まる', async () => {
    const controller = new AbortController();
    const reason = new DOMException('中止', 'AbortError');
    const onProgress = vi.fn(() => controller.abort(reason));
    await expect(reader().readPages(bufferOf(minimalPdf([page(), page(), page()])), onProgress, controller.signal)).rejects.toBe(reason);
    expect(onProgress).toHaveBeenCalledTimes(1);
  });

  it('始める前に中止されていれば pdf.js を読み込まない', async () => {
    const load = vi.fn(loadLegacy);
    const signal = AbortSignal.abort();
    await expect(reader(load).readPages(bufferOf(minimalPdf([page()])), undefined, signal)).rejects.toBe(signal.reason);
    expect(load).not.toHaveBeenCalled();
  });
});

describe('PdfJsReader の失敗', () => {
  it('PDF でない・壊れたデータは FileReadError（文言はそのまま画面に出す）', async () => {
    const notPdf = await reader().readPages(bufferOf(new TextEncoder().encode('架空のテキストファイル'))).catch((e: unknown) => e);
    expect(notPdf).toBeInstanceOf(FileReadError);
    expect((notPdf as Error).message).toBe('PDF を開けませんでした（パスワード付きの PDF は読めません）');
    const truncated = minimalPdf([page()]).slice(0, 200);
    await expect(reader().readPages(bufferOf(truncated))).rejects.toBeInstanceOf(FileReadError);
  });

  it('pdf.js を読み込めなければ（オフラインなど）PdfLibraryLoadError', async () => {
    const failing = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
    const error = await reader(failing).readPages(bufferOf(minimalPdf([page()]))).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PdfLibraryLoadError);
    expect((error as Error).message).toContain('インターネット接続が必要です（教材は送信しません）');
  });
});

describe('架空の教材を PDF にして、読み取り → 解析 → 検証を通す', () => {
  const direct = validateTextbook(parseTextbook(fictionalTextbookPages(), { fileName: 'fictional.pdf' }), 'GK02');

  it.each([0, 90] as const)('回転 %i 度: 150問すべて合格し、断片から直接解析したときと同じ問題になる', async (rotate) => {
    const pdfPages = fictionalTextbookPages().map(
      (p): PdfPage => ({ width: p.width, height: p.height, rotate, texts: p.fragments.map((f) => ({ text: f.text, x: f.x, y: f.y, size: f.height })) }),
    );
    const pages = await reader().readPages(bufferOf(minimalPdf(pdfPages, { glyphWidth })));
    const parsed = parseTextbook(pages, { fileName: 'fictional.pdf' });
    const report = validateTextbook(parsed, parsed.subject ?? 'GK01');
    expect({ subject: report.subject, problems: report.problems, bookIssues: report.bookIssues, notes: report.notes }).toEqual({
      subject: 'GK02',
      problems: [],
      bookIssues: [],
      notes: [],
    });
    expect(report.isComplete()).toBe(true);
    expect(report.questions.map((q) => q.toSnapshot())).toEqual(direct.questions.map((q) => q.toSnapshot()));
  }, 60_000);

  // 右側の印の書き方の違い（前に番号・字の間の空白・半角）も、pdf.js で取り出した後に読める
  it.each(['prefixed', 'spaced', 'compat'] as const)('印の書き方 %s: 150問すべて合格する', async (labelStyle) => {
    const pdfPages = fictionalTextbookPages({ labelStyle }).map(
      (p): PdfPage => ({ width: p.width, height: p.height, texts: p.fragments.map((f) => ({ text: f.text, x: f.x, y: f.y, size: f.height })) }),
    );
    const pages = await reader().readPages(bufferOf(minimalPdf(pdfPages, { glyphWidth })));
    const parsed = parseTextbook(pages, { fileName: 'fictional.pdf' });
    const report = validateTextbook(parsed, parsed.subject ?? 'GK01');
    expect({ problems: report.problems, bookIssues: report.bookIssues, pageChecks: parsed.pageChecks }).toEqual({ problems: [], bookIssues: [], pageChecks: [] });
    expect(report.questions.map((q) => q.toSnapshot())).toEqual(direct.questions.map((q) => q.toSnapshot()));
  }, 60_000);
});
