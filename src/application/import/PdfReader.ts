import type { PageText } from '../../domain/textbook/PageText';

/** 読んだページの数と全体のページの数（「34 / 77ページ」） */
export type ReadProgress = (page: number, pages: number) => void;

/** PDF の読み取り（実装: PdfJsReader。開発・通しのテストでは FakePdfReader。design.md 4.2） */
export interface PdfReader {
  /**
   * 全ページの大きさと文字の断片（左上が原点・y は下向き・単位は pt）。
   * 開けない（壊れた・パスワード付き）なら FileReadError、pdf.js を読み込めなければ PdfLibraryLoadError、
   * signal で中止したら signal.reason を投げる
   */
  readPages(pdf: ArrayBuffer, onProgress?: ReadProgress, signal?: AbortSignal): Promise<PageText[]>;
}
