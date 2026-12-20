import { ValidationError } from '../shared/errors';
import { isChoiceKey, type ChoiceKey } from './ChoiceKey';
import { isPackId } from './ImportedPack';
import type { Question } from './Question';
import { QuestionId } from './QuestionId';

/** やさしい解説の長さの上限（design.md 4.9） */
export const EASY_BODY_MAX_LENGTH = 2000;
export const EASY_POINT_MAX_LENGTH = 200;
export const EASY_TERMS_MAX_COUNT = 8;
export const EASY_TERM_MAX_LENGTH = 40;
export const EASY_MEANING_MAX_LENGTH = 200;

/** 用語と短い説明 */
export interface EasyTerm {
  readonly term: string;
  readonly meaning: string;
}

export interface EasyExplanationSnapshot {
  readonly questionId: string;
  /** 書いたときの正答の記号（問題の正答と違えば出さない） */
  readonly correctKey: ChoiceKey;
  readonly body: string;
  readonly point: string | null;
  readonly terms: readonly EasyTerm[];
  /** 取り込んだやさしい解説ファイルの ID（UUID） */
  readonly fileId: string;
  readonly importedAt: Date;
}

function requireText(field: string, value: unknown, max: number): string {
  if (typeof value !== 'string' || value.trim() === '') throw new ValidationError(field, `${field} が空です`);
  if (value.length > max) throw new ValidationError(field, `${field} が長すぎます（${max}字まで）`);
  return value;
}

/**
 * 問題ごとのやさしい解説（不変。design.md 4.9）。Claude が会話で見せてもらった問題・解説から初心者向けに書いたもの。
 * 教材の言い換えなので、端末の中（IndexedDB）にだけ持ち、バックアップにも入れない
 */
export class EasyExplanation {
  private constructor(
    readonly questionId: QuestionId,
    readonly correctKey: ChoiceKey,
    readonly body: string,
    readonly point: string | null,
    readonly terms: readonly EasyTerm[],
    readonly fileId: string,
    readonly importedAt: Date,
  ) {}

  /** 形が違えば ValidationError（field は項目の名前。例 `terms.2.meaning`） */
  static create(params: EasyExplanationSnapshot): EasyExplanation {
    if (typeof params.questionId !== 'string' || !QuestionId.isValid(params.questionId)) throw new ValidationError('questionId', '問題 ID の形が違います');
    if (typeof params.correctKey !== 'string' || !isChoiceKey(params.correctKey)) throw new ValidationError('correctKey', '正答の記号が違います');
    const body = requireText('body', params.body, EASY_BODY_MAX_LENGTH);
    const point = params.point === null ? null : requireText('point', params.point, EASY_POINT_MAX_LENGTH);
    if (!Array.isArray(params.terms)) throw new ValidationError('terms', '用語が配列ではありません');
    if (params.terms.length > EASY_TERMS_MAX_COUNT) throw new ValidationError('terms', `用語は${EASY_TERMS_MAX_COUNT}個までです`);
    const terms = params.terms.map((raw: unknown, i): EasyTerm => {
      if (typeof raw !== 'object' || raw === null) throw new ValidationError(`terms.${i}`, '用語の形が違います');
      const t = raw as Record<string, unknown>;
      return Object.freeze({
        term: requireText(`terms.${i}.term`, t.term, EASY_TERM_MAX_LENGTH),
        meaning: requireText(`terms.${i}.meaning`, t.meaning, EASY_MEANING_MAX_LENGTH),
      });
    });
    if (typeof params.fileId !== 'string' || !isPackId(params.fileId)) throw new ValidationError('fileId', 'fileId が UUID の形ではありません');
    if (!(params.importedAt instanceof Date) || Number.isNaN(params.importedAt.getTime())) throw new ValidationError('importedAt', '取り込んだ日時が読めません');
    return new EasyExplanation(
      params.questionId,
      params.correctKey,
      body,
      point,
      Object.freeze(terms),
      params.fileId.toLowerCase(),
      new Date(params.importedAt.getTime()),
    );
  }

  /** この問題に出してよいか（同じ問題で、正答の記号が同じ。取り込み直して正答が変わったら出さない） */
  fits(question: Pick<Question, 'id' | 'correctKey'>): boolean {
    return question.id === this.questionId && question.correctKey === this.correctKey;
  }

  toSnapshot(): EasyExplanationSnapshot {
    return {
      questionId: this.questionId,
      correctKey: this.correctKey,
      body: this.body,
      point: this.point,
      terms: this.terms.map((t) => ({ ...t })),
      fileId: this.fileId,
      importedAt: new Date(this.importedAt.getTime()),
    };
  }
}

/** 問題に出すやさしい解説（無い・正答の記号が違えば null） */
export function easyExplanationFor(
  question: Pick<Question, 'id' | 'correctKey'>,
  explanations: ReadonlyMap<QuestionId, EasyExplanation>,
): EasyExplanation | null {
  const found = explanations.get(question.id);
  return found !== undefined && found.fits(question) ? found : null;
}
