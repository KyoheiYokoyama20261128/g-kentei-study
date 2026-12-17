import type { SubjectCode } from '../src/domain/question/SubjectCode';
import { charWidth, fictionalTextbookPages } from '../src/testing/fictionalTextbook';
import { minimalPdf, type PdfPage } from '../src/testing/minimalPdf';

/**
 * 本番ビルドの通しのテスト用: 架空の教材（150問）を本物の PDF にする（design.md 4.7・7.1）。
 * テストの中でその場で作り、ファイルには書かない（リポジトリにも置かない）。中身はすべて架空の文字
 */
export function fictionalPdf(subject: SubjectCode) {
  const pages = fictionalTextbookPages({ subject }).map(
    (p): PdfPage => ({ width: p.width, height: p.height, texts: p.fragments.map((f) => ({ text: f.text, x: f.x, y: f.y, size: f.height })) }),
  );
  const bytes = minimalPdf(pages, { glyphWidth: (char) => charWidth(char, 1000) });
  return { name: `fictional-${subject}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from(bytes) };
}
