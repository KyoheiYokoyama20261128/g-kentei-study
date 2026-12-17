/** 業務ルールに反する操作（例: 終わった演習に答える）。画面には出さず、バグとして扱う */
export class DomainError extends Error {
  override name = 'DomainError';
}

/**
 * 値が形・範囲に合わない（例: 問題 ID の形が違う・選択肢が4つでない）。
 * 文言に教材の文を入れない（項目の名前と理由だけ。CLAUDE.md）
 */
export class ValidationError extends DomainError {
  override name = 'ValidationError';

  constructor(
    /** 合わなかった項目の名前（例: 'choices'） */
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}
