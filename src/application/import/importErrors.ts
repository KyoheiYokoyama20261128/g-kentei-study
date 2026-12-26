import { UserFacingError } from '../errors';

/** PDF を開けない（壊れている・パスワード付き・PDF でない。design.md 4.5） */
export class FileReadError extends UserFacingError {
  constructor(options?: { cause?: unknown }) {
    super('PDF を開けませんでした（パスワード付きの PDF は読めません）', options);
  }
}

/** いま選んでいる資格は PDF の取り込みに対応していない（情報セキュリティマネジメント試験。追加問題ファイルだけで取り込む。PR 35） */
export class PdfNotSupportedError extends UserFacingError {
  constructor() {
    super('この資格では PDF を取り込めません。追加問題ファイル（.gkq.json）を選んでください');
  }
}

/**
 * PDF を読む部品（pdf.js）を読み込めない。pdf.js はオフライン用のキャッシュに入れないので、
 * オフラインで取り込もうとすると起きる（design.md 4.1・8.2 Q15）
 */
export class PdfLibraryLoadError extends UserFacingError {
  constructor(options?: { cause?: unknown }) {
    super('PDF を読む部品を読み込めませんでした。取り込みにはインターネット接続が必要です（教材は送信しません）', options);
  }
}
