/**
 * テスト専用: 小さな PDF をメモリの中で作る（ファイルは作らない・コミットしない）。
 * PdfJsReader が本物の pdf.js で座標を正しく変換できるか、架空の教材を PDF にして最後まで読めるかを確かめる（design.md 4.7）。
 *
 * フォントは埋め込まない（日本語のフォントを入れると大きくなるため）。文字の形は無く、文字の幅と文字の対応表だけを持つ:
 * - 'identity': 文字ごとに番号を振り（Identity-H）、幅（/W）と文字の対応（/ToUnicode）を書く。幅を自由に決められる
 * - 'unijis': 日本語の既定の対応表（UniJIS-UCS2-H）を使う。pdf.js が補助ファイル cmaps を読むかを確かめる。幅は全部1文字分
 */

/** 置く文字。座標は表示のページの左上が原点・y は下向き・単位 pt（x・y は基準線の左端）。PageText の断片と同じ */
export interface PdfText {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export interface PdfPage {
  /** 表示の大きさ（回転した後） */
  readonly width: number;
  readonly height: number;
  /** ページの回転（/Rotate）。90 なら縦長の紙を時計回りに回して横長に見せる */
  readonly rotate?: 0 | 90;
  readonly texts: readonly PdfText[];
}

export interface MinimalPdfOptions {
  readonly encoding?: 'identity' | 'unijis';
  /** identity のときの1文字の幅（文字の大きさを 1000 としたとき）。既定は全部 1000 */
  readonly glyphWidth?: (char: string) => number;
}

const num = (n: number) => String(Math.round(n * 1000) / 1000);
const hex4 = (n: number) => n.toString(16).toUpperCase().padStart(4, '0');

function utf16Hex(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) out += hex4(text.charCodeAt(i));
  return out;
}

/** 文字を置く行列（表示の座標 → PDF の座標。回転していれば文字も回す） */
function textMatrix(page: PdfPage, t: PdfText): number[] {
  if (page.rotate === 90) {
    // 表示の (x, y) = PDF の (y, x)。表示の右向き = PDF の上向き、表示の上向き = PDF の左向き
    return [0, t.size, -t.size, 0, t.y, t.x];
  }
  return [t.size, 0, 0, t.size, t.x, page.height - t.y];
}

export function minimalPdf(pages: readonly PdfPage[], options: MinimalPdfOptions = {}): Uint8Array {
  const encoding = options.encoding ?? 'identity';
  const glyphWidth = options.glyphWidth ?? (() => 1000);

  // identity: 出てくる文字に 1 から番号を振る（BMP の文字だけ）
  const cids = new Map<string, number>();
  if (encoding === 'identity') {
    for (const page of pages) {
      for (const t of page.texts) {
        for (const char of t.text) {
          if (char.length !== 1) throw new Error('minimalPdf: BMP の外の文字は使えません');
          if (!cids.has(char)) cids.set(char, cids.size + 1);
        }
      }
    }
  }
  const encode = (text: string) => (encoding === 'identity' ? [...text].map((c) => hex4(cids.get(c)!)).join('') : utf16Hex(text));

  const objects: string[] = [];
  const add = (body: string) => {
    objects.push(body);
    return objects.length;
  };
  const stream = (content: string, dict = '') => `<< ${dict} /Length ${content.length} >>\nstream\n${content}\nendstream`;

  const catalog = add('');
  const pagesObj = add('');
  let font: number;
  if (encoding === 'identity') {
    const entries = [...cids.entries()];
    const blocks: string[] = [];
    for (let i = 0; i < entries.length; i += 100) {
      const chunk = entries.slice(i, i + 100);
      blocks.push(`${chunk.length} beginbfchar\n${chunk.map(([c, cid]) => `<${hex4(cid)}> <${utf16Hex(c)}>`).join('\n')}\nendbfchar`);
    }
    const cmap = [
      '/CIDInit /ProcSet findresource begin 12 dict begin begincmap',
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
      '/CMapName /Adobe-Identity-UCS def /CMapType 2 def',
      '1 begincodespacerange <0000> <FFFF> endcodespacerange',
      ...blocks,
      'endcmap CMapName currentdict /CMap defineresource pop end end',
    ].join('\n');
    const toUnicode = add(stream(cmap));
    const descriptor = add('<< /Type /FontDescriptor /FontName /FictionalGothic /Flags 4 /FontBBox [0 -120 1000 880] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 700 /StemV 80 >>');
    const widths = entries.map(([c]) => num(glyphWidth(c))).join(' ');
    const cidFont = add(
      `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /FictionalGothic /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descriptor} 0 R /DW 1000 /W [1 [${widths}]] /CIDToGIDMap /Identity >>`,
    );
    font = add(`<< /Type /Font /Subtype /Type0 /BaseFont /FictionalGothic /Encoding /Identity-H /DescendantFonts [${cidFont} 0 R] /ToUnicode ${toUnicode} 0 R >>`);
  } else {
    const descriptor = add('<< /Type /FontDescriptor /FontName /HeiseiKakuGo-W5 /Flags 4 /FontBBox [0 -120 1000 880] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 700 /StemV 80 >>');
    const cidFont = add(
      `<< /Type /Font /Subtype /CIDFontType0 /BaseFont /HeiseiKakuGo-W5 /CIDSystemInfo << /Registry (Adobe) /Ordering (Japan1) /Supplement 6 >> /FontDescriptor ${descriptor} 0 R /DW 1000 >>`,
    );
    font = add(`<< /Type /Font /Subtype /Type0 /BaseFont /HeiseiKakuGo-W5 /Encoding /UniJIS-UCS2-H /DescendantFonts [${cidFont} 0 R] >>`);
  }

  const kids: number[] = [];
  for (const page of pages) {
    const ops = page.texts.map((t) => `${textMatrix(page, t).map(num).join(' ')} Tm <${encode(t.text)}> Tj`);
    const contents = add(stream(`BT\n/F1 1 Tf\n${ops.join('\n')}\nET`));
    const mediaBox = page.rotate === 90 ? `0 0 ${num(page.height)} ${num(page.width)}` : `0 0 ${num(page.width)} ${num(page.height)}`;
    kids.push(
      add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [${mediaBox}] /Rotate ${page.rotate ?? 0} /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${contents} 0 R >>`),
    );
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objects[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

  // 中身は ASCII だけなので、文字の数 = バイトの数
  let out = '%PDF-1.7\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
