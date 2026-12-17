import { FileReadError, PdfLibraryLoadError } from '../../application/import/importErrors';
import type { PdfReader, ReadProgress } from '../../application/import/PdfReader';
import type { PageText, TextFragment } from '../../domain/textbook/PageText';
import { toFragment } from './pdfCoordinates';

type PdfJs = typeof import('pdfjs-dist');
export type PdfDocument = Awaited<ReturnType<PdfJs['getDocument']>['promise']>;
/** pdf.js のうち使うところ（テストでは Node 用の legacy 版を渡す） */
export type PdfJsLibrary = Pick<PdfJs, 'getDocument'>;

let loading: Promise<PdfJsLibrary> | null = null;

/** pdf.js は大きいので、取り込みのときだけ読み込む（design.md 4.1）。失敗したら次にまた試す */
function loadPdfJs(): Promise<PdfJsLibrary> {
  loading ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
    .then(([lib, worker]) => {
      lib.GlobalWorkerOptions.workerSrc = worker.default;
      return lib;
    })
    .catch((e: unknown) => {
      loading = null;
      throw e;
    });
  return loading;
}

/** getDocument に渡す補助ファイルの場所（日本語の文字の対応表 cmaps・標準フォント。vite.config.ts の pdfjsAssets） */
export function pdfAssetOptions(assetsBase: string) {
  return {
    cMapUrl: `${assetsBase}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${assetsBase}standard_fonts/`,
  };
}

/**
 * 文書の全ページの大きさと文字の断片（左上原点・y 下向き・pt。design.md 4.2）。fixture のテストからも使う。
 * 1ページ読むごとに進み具合を知らせ、中止されていたら signal.reason を投げる
 */
export async function readDocumentPages(doc: PdfDocument, onProgress?: ReadProgress, signal?: AbortSignal): Promise<PageText[]> {
  const pages: PageText[] = [];
  for (let n = 1; n <= doc.numPages; n += 1) {
    signal?.throwIfAborted();
    const page = await doc.getPage(n);
    try {
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const fragments: TextFragment[] = [];
      for (const item of content.items) {
        if (!('str' in item)) continue; // 印の付いた範囲の区切り（文字ではない）
        const fragment = toFragment(item, viewport.transform);
        if (fragment !== null) fragments.push(fragment);
      }
      pages.push({ pageNumber: n, width: viewport.width, height: viewport.height, fragments });
    } finally {
      page.cleanup();
    }
    onProgress?.(n, doc.numPages);
  }
  return pages;
}

/**
 * pdfjs-dist で PDF のページの文字の断片を取り出す（端末の中だけで読む。教材はどこにも送らない）。
 * assetsBase には補助ファイル（vite.config.ts の pdfjsAssets）の置き場所を渡す
 */
export class PdfJsReader implements PdfReader {
  constructor(
    private readonly assetsBase: string,
    private readonly load: () => Promise<PdfJsLibrary> = loadPdfJs,
  ) {}

  readPages(pdf: ArrayBuffer, onProgress?: ReadProgress, signal?: AbortSignal): Promise<PageText[]> {
    return this.withDocument(pdf, signal, (doc) => readDocumentPages(doc, onProgress, signal));
  }

  private async withDocument<T>(pdf: ArrayBuffer, signal: AbortSignal | undefined, run: (doc: PdfDocument) => Promise<T>): Promise<T> {
    signal?.throwIfAborted();
    let lib: PdfJsLibrary;
    try {
      lib = await this.load();
    } catch (e) {
      throw new PdfLibraryLoadError({ cause: e });
    }
    signal?.throwIfAborted();

    const task = lib.getDocument({
      // pdf.js は渡した領域を worker に移すので、写しを渡す（同じファイルを読み直せるように）
      data: new Uint8Array(pdf.slice(0)),
      enableXfa: false,
      ...pdfAssetOptions(this.assetsBase),
    });
    // 中止されたら読み込みを止める（読み込み中・ページを読んでいる途中のどちらでも）
    const abort = () => void task.destroy();
    signal?.addEventListener('abort', abort, { once: true });
    try {
      let doc: PdfDocument;
      try {
        doc = await task.promise;
      } catch (e) {
        signal?.throwIfAborted();
        throw new FileReadError({ cause: e });
      }
      try {
        return await run(doc);
      } catch (e) {
        signal?.throwIfAborted();
        throw new FileReadError({ cause: e });
      }
    } finally {
      signal?.removeEventListener('abort', abort);
      await task.destroy();
    }
  }
}
