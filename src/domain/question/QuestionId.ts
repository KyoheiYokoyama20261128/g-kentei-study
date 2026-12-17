import { ValidationError } from '../shared/errors';
import { isSubjectCode, type SubjectCode } from './SubjectCode';

/**
 * 問題 ID（`GK02-0003`: 科目コード＋`-`＋4桁の番号。design.md 2.2）。
 * IndexedDB・Map のキーにそのまま使えるよう、中身は文字列（ブランド付き）。
 * 追加した問題の形（`T1-0001`。design.md 4.8）は、問題の追加の PR で足す
 */
export type QuestionId = string & { readonly __brand: 'QuestionId' };

const PATTERN = /^(GK0[1-6])-(\d{4})$/;
const MAX_NUMBER = 9999;

function assertNumber(number: number): void {
  if (!Number.isInteger(number) || number < 1 || number > MAX_NUMBER) {
    throw new ValidationError('number', `問題の番号は 1〜${MAX_NUMBER} の整数です（${number}）`);
  }
}

export const QuestionId = {
  of(subject: SubjectCode, number: number): QuestionId {
    if (!isSubjectCode(subject)) throw new ValidationError('subject', `科目コードが違います（${String(subject)}）`);
    assertNumber(number);
    return `${subject}-${String(number).padStart(4, '0')}` as QuestionId;
  },

  /** 文字列から。形が違えば ValidationError */
  parse(text: string): QuestionId {
    const match = PATTERN.exec(text);
    if (match === null) throw new ValidationError('id', `問題 ID の形が違います（${text}）`);
    assertNumber(Number(match[2]));
    return text as QuestionId;
  },

  isValid(text: string): text is QuestionId {
    const match = PATTERN.exec(text);
    return match !== null && Number(match[2]) >= 1;
  },

  subjectOf(id: QuestionId): SubjectCode {
    return id.slice(0, 4) as SubjectCode;
  },

  numberOf(id: QuestionId): number {
    return Number(id.slice(5));
  },

  /** 科目 → 番号の順 */
  compare(a: QuestionId, b: QuestionId): number {
    return a < b ? -1 : a > b ? 1 : 0;
  },
};
