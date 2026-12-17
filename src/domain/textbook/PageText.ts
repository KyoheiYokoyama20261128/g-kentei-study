/**
 * 文字の断片（pdf.js の1つの文字列）。座標はページの左上が原点、y は下向き、単位は pt（design.md 2.3・4.2）。
 * x・y は文字の基準線の左端。座標の変換は infrastructure の PdfJsReader が行う
 */
export interface TextFragment {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 1ページ分の大きさと文字の断片 */
export interface PageText {
  /** 1 から */
  readonly pageNumber: number;
  readonly width: number;
  readonly height: number;
  readonly fragments: readonly TextFragment[];
}
