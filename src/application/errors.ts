/**
 * message をそのまま画面に出してよいエラーの基底（mochimono-check から。design.md 6.2）。
 * インフラ層の実装（PdfJsReader など）が投げ、UI はそのまま表示する。**message に教材の文は入れない**（CLAUDE.md）
 */
export class UserFacingError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}
