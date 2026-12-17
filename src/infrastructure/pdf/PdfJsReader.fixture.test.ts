import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import { parseTextbook } from '../../domain/textbook/TextbookParser';
import { validateTextbook } from '../../domain/textbook/TextbookValidator';
import { PdfJsReader, type PdfJsLibrary } from './PdfJsReader';

/**
 * 実物の教材（tests/fixtures/*.pdf）を使う確かめ（design.md 4.7）。**教材はコミットしない**（tests/fixtures/ と *.pdf は
 * .gitignore 済み・教材チェックでも失敗する）。ファイルが無ければスキップする（CI では常にスキップ）。
 *
 * 期待値のファイルは作らない（検証そのものが期待値: 1冊ごとに「150問すべて合格・冊の問題点なし」）。
 * **失敗の表示に教材の文を出さない**: テストの名前はファイル名でなく「n 冊目」、比べるのは科目コード・数・番号と種類だけ
 */
const FIXTURES = join(process.cwd(), 'tests', 'fixtures');
const files = existsSync(FIXTURES) ? readdirSync(FIXTURES).filter((f) => /\.pdf$/iu.test(f)).sort() : [];
const ASSETS = `${join(process.cwd(), 'node_modules', 'pdfjs-dist')}/`;
// Node では legacy 版を使う（ブラウザでは PdfJsReader が通常版を読み込む）
const reader = new PdfJsReader(ASSETS, () => import('pdfjs-dist/legacy/build/pdf.mjs') as unknown as Promise<PdfJsLibrary>);

const subjects: (SubjectCode | null)[] = [];

describe.skipIf(files.length === 0)('PdfJsReader（実物の教材。tests/fixtures にあるときだけ）', () => {
  it.each(files.map((file, i) => [i + 1, file] as const))('%i 冊目', async (_n, file) => {
    const data = readFileSync(join(FIXTURES, file));
    const pages = await reader.readPages(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
    const parsed = parseTextbook(pages, { fileName: file });
    subjects.push(parsed.subject);
    const report = validateTextbook(parsed, parsed.subject ?? 'GK01');
    // 参考（保存は止めない）は失敗にせず、種類と番号だけを出す
    if (report.notes.length > 0) console.info(`${parsed.subject ?? '科目不明'} の参考:`, JSON.stringify(report.notes));
    // 「正答：」の数が合わないページの調査用の情報（数と字の種類だけ。最初の3ページ）
    if (parsed.pageChecks.length > 0) console.info(`${parsed.subject ?? '科目不明'} の調査用の情報:`, JSON.stringify(parsed.pageChecks.slice(0, 3)));
    expect({
      subject: parsed.subject === null ? '科目が分からない' : 'ok',
      pages: pages.length > 0,
      passed: report.questions.length,
      problems: report.problems,
      bookIssues: report.bookIssues,
    }).toEqual({ subject: 'ok', pages: true, passed: 150, problems: [], bookIssues: [] });
  }, 120_000);

  it('冊ごとに科目が違う', () => {
    const found = subjects.filter((s) => s !== null);
    expect([...new Set(found)].sort()).toEqual([...found].sort());
  });
});
