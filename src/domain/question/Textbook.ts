import { ValidationError } from '../shared/errors';
import { isTextbookSubject, type SubjectCode } from './SubjectCode';

export interface TextbookSnapshot {
  readonly subject: SubjectCode;
  readonly questionCount: number;
  readonly importedAt: Date;
  readonly fileName: string;
  readonly problemCount: number;
}

function requireCount(field: string, value: number): number {
  if (!Number.isInteger(value) || value < 0) throw new ValidationError(field, `${field} は 0 以上の整数です（${value}）`);
  return value;
}

/** 取り込んだ1冊の情報（不変。design.md 2.2）。科目がキー */
export class Textbook {
  private constructor(
    readonly subject: SubjectCode,
    /** 保存した問題の数 */
    readonly questionCount: number,
    /** 最後に取り込んだ日時 */
    readonly importedAt: Date,
    /** 選んだファイルの名前（この端末の中だけ。画面の「取り込み済み」に出す） */
    readonly fileName: string,
    /** 取り込みのときに不合格だった問題の数（0 なら全問合格） */
    readonly problemCount: number,
  ) {}

  static create(params: TextbookSnapshot): Textbook {
    if (!isTextbookSubject(params.subject)) throw new ValidationError('subject', '科目コードが違います');
    if (!(params.importedAt instanceof Date) || Number.isNaN(params.importedAt.getTime())) {
      throw new ValidationError('importedAt', '取り込んだ日時が違います');
    }
    return new Textbook(
      params.subject,
      requireCount('questionCount', params.questionCount),
      new Date(params.importedAt.getTime()),
      params.fileName,
      requireCount('problemCount', params.problemCount),
    );
  }

  /** 全問合格で取り込めたか */
  isComplete(): boolean {
    return this.problemCount === 0;
  }

  toSnapshot(): TextbookSnapshot {
    return {
      subject: this.subject,
      questionCount: this.questionCount,
      importedAt: new Date(this.importedAt.getTime()),
      fileName: this.fileName,
      problemCount: this.problemCount,
    };
  }
}
