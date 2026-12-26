import { ValidationError } from '../shared/errors';
import { isTextbookSubject, type SubjectCode } from './SubjectCode';

/**
 * 問題 ID（design.md 2.2）。教材の PDF の問題は `GK02-0003`（科目コード＋`-`＋4桁の番号）、
 * 追加した問題は `T1-0001`（追加問題ファイルの記号＋`-`＋4桁の番号。科目は入れない。design.md 4.8）。
 * 情報セキュリティマネジメント試験の追加した問題は `S1-0001`（記号の文字で資格を分ける。PR 35）。
 * IndexedDB・Map のキーにそのまま使えるよう、中身は文字列（ブランド付き）
 */
export type QuestionId = string & { readonly __brand: 'QuestionId' };

const TEXTBOOK_PATTERN = /^(GK0[1-6])-(\d{4})$/;
const ADDED_PATTERN = /^([TS][1-9]\d{0,2})-(\d{4})$/;
/** 追加問題ファイルの記号（G検定は `T`、情報セキュリティマネジメント試験は `S` と数字。T1〜T999・S1〜S999） */
const PACK_CODE_PATTERN = /^[TS][1-9]\d{0,2}$/;
const MAX_NUMBER = 9999;

function assertNumber(number: number): void {
  if (!Number.isInteger(number) || number < 1 || number > MAX_NUMBER) {
    throw new ValidationError('number', `問題の番号は 1〜${MAX_NUMBER} の整数です（${number}）`);
  }
}

function matchOf(text: string): RegExpExecArray | null {
  return TEXTBOOK_PATTERN.exec(text) ?? ADDED_PATTERN.exec(text);
}

/** 追加問題ファイルの記号の形か（`T1`・`T12`。0 で始まる数字は使わない） */
export function isPackCode(text: string): boolean {
  return PACK_CODE_PATTERN.test(text);
}

/** 記号の文字（T12 → 'T'）。資格を表す（certificationOfPackCode） */
export function packCodeLetter(code: string): string {
  return code.slice(0, 1);
}

/** 記号の数字（T12 → 12） */
export function packCodeNumber(code: string): number {
  return Number(code.slice(1));
}

export const QuestionId = {
  /** 教材の PDF の問題の ID */
  of(subject: SubjectCode, number: number): QuestionId {
    if (!isTextbookSubject(subject)) throw new ValidationError('subject', `科目コードが違います（${String(subject)}）`);
    assertNumber(number);
    return `${subject}-${String(number).padStart(4, '0')}` as QuestionId;
  },

  /** 追加した問題の ID（`T1-0001`） */
  added(code: string, number: number): QuestionId {
    if (!isPackCode(code)) throw new ValidationError('code', '追加問題ファイルの記号の形が違います');
    assertNumber(number);
    return `${code}-${String(number).padStart(4, '0')}` as QuestionId;
  },

  /** 文字列から（どちらの形も）。形が違えば ValidationError */
  parse(text: string): QuestionId {
    const match = matchOf(text);
    if (match === null) throw new ValidationError('id', `問題 ID の形が違います（${text}）`);
    assertNumber(Number(match[2]));
    return text as QuestionId;
  },

  isValid(text: string): text is QuestionId {
    const match = matchOf(text);
    return match !== null && Number(match[2]) >= 1;
  },

  /** 追加した問題の ID か（`T1-0001` の形） */
  isAdded(id: QuestionId): boolean {
    return ADDED_PATTERN.test(id);
  },

  /** 教材の PDF の問題の科目（追加した問題は ID に科目が無いので null。科目は Question.subject を使う） */
  subjectOf(id: QuestionId): SubjectCode | null {
    const match = TEXTBOOK_PATTERN.exec(id);
    return match === null ? null : (match[1] as SubjectCode);
  },

  /** ID の前半（科目コードか、追加問題ファイルの記号） */
  codeOf(id: QuestionId): string {
    return id.slice(0, id.indexOf('-'));
  },

  numberOf(id: QuestionId): number {
    return Number(id.slice(id.indexOf('-') + 1));
  },

  /**
   * 問題を groups 個の組に分けるときの組（0〜groups−1）。ID だけで決まり、同じ科目の続いた番号は順に別の組になる。
   * 科目（記号）ごとに始まりをずらす（どの科目も同じ組から始まらないように）
   */
  spreadIndex(id: QuestionId, groups: number): number {
    const offset = [...QuestionId.codeOf(id)].reduce((sum, c) => sum + c.charCodeAt(0), 0);
    return (offset + QuestionId.numberOf(id)) % groups;
  },

  /** 教材の問題（科目 → 番号の順）→ 追加した問題（記号の数字 → 番号の順。T2 は T10 より前） */
  compare(a: QuestionId, b: QuestionId): number {
    const addedA = QuestionId.isAdded(a);
    const addedB = QuestionId.isAdded(b);
    if (addedA !== addedB) return addedA ? 1 : -1;
    if (addedA) {
      const letterA = packCodeLetter(a);
      const letterB = packCodeLetter(b);
      if (letterA !== letterB) return letterA < letterB ? -1 : 1;
      const byCode = packCodeNumber(QuestionId.codeOf(a)) - packCodeNumber(QuestionId.codeOf(b));
      if (byCode !== 0) return byCode;
      return QuestionId.numberOf(a) - QuestionId.numberOf(b);
    }
    return a < b ? -1 : a > b ? 1 : 0;
  },
};
