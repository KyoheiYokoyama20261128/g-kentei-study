import { ValidationError } from '../shared/errors';
import { isPackCode } from './QuestionId';

export interface ImportedPackSnapshot {
  readonly packId: string;
  readonly code: string;
  readonly title: string;
  readonly questionCount: number;
  readonly problemCount: number;
  readonly importedAt: Date;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 追加問題ファイルの packId の形（UUID） */
export function isPackId(text: string): boolean {
  return UUID_PATTERN.test(text);
}

function requireCount(field: string, value: number): number {
  if (!Number.isInteger(value) || value < 0) throw new ValidationError(field, `${field} は 0 以上の整数です（${value}）`);
  return value;
}

/**
 * 取り込んだ追加問題ファイルの情報（不変。design.md 4.8）。packId がキーで、記号（`T1`）もほかのファイルと重ならない。
 * 設定の画面の「教材データ」に出す（次に使う記号が分かるように）
 */
export class ImportedPack {
  private constructor(
    readonly packId: string,
    /** 記号（`T1`）。問題の ID の前半 */
    readonly code: string,
    /** ファイルの名前（作ったときに付けたもの。この端末の中だけ） */
    readonly title: string,
    /** 保存した問題の数 */
    readonly questionCount: number,
    /** 取り込みのときに不合格だった問題の数（0 なら全問合格） */
    readonly problemCount: number,
    /** 最後に取り込んだ日時 */
    readonly importedAt: Date,
  ) {}

  static create(params: ImportedPackSnapshot): ImportedPack {
    if (typeof params.packId !== 'string' || !isPackId(params.packId)) throw new ValidationError('packId', 'packId が UUID の形ではありません');
    if (typeof params.code !== 'string' || !isPackCode(params.code)) throw new ValidationError('code', '記号の形が違います');
    if (typeof params.title !== 'string' || params.title.trim() === '') throw new ValidationError('title', '名前が空です');
    if (!(params.importedAt instanceof Date) || Number.isNaN(params.importedAt.getTime())) {
      throw new ValidationError('importedAt', '取り込んだ日時が違います');
    }
    return new ImportedPack(
      params.packId.toLowerCase(),
      params.code,
      params.title,
      requireCount('questionCount', params.questionCount),
      requireCount('problemCount', params.problemCount),
      new Date(params.importedAt.getTime()),
    );
  }

  /** 全問合格で取り込めたか */
  isComplete(): boolean {
    return this.problemCount === 0;
  }

  toSnapshot(): ImportedPackSnapshot {
    return {
      packId: this.packId,
      code: this.code,
      title: this.title,
      questionCount: this.questionCount,
      problemCount: this.problemCount,
      importedAt: new Date(this.importedAt.getTime()),
    };
  }
}
