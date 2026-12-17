import { ValidationError } from '../shared/errors';
import { CHOICE_KEYS, isChoiceKey, type ChoiceKey } from './ChoiceKey';
import { isDifficulty, type Difficulty } from './Difficulty';
import { QuestionId } from './QuestionId';
import { isSubjectCode, type SubjectCode } from './SubjectCode';

/** 1つの選択肢と、その肢の解説 */
export interface Choice {
  readonly key: ChoiceKey;
  readonly text: string;
  readonly explanation: string;
}

/** 問題の出どころ。教材の PDF から取り込んだもの／追加問題ファイル（design.md 4.8） */
export type QuestionSource = 'textbook' | 'added';

/** 保存用のプレーンな形（toSnapshot。IndexedDB の形は infrastructure の DTO で決める） */
export interface QuestionSnapshot {
  readonly id: string;
  readonly subject: SubjectCode;
  readonly number: number;
  readonly majorCategory: string;
  readonly minorCategory: string;
  readonly difficulty: Difficulty;
  readonly stem: string;
  readonly choices: readonly Choice[];
  readonly correctKey: ChoiceKey;
  readonly overallExplanation: string;
  readonly syllabusNote: string | null;
  readonly reference: string | null;
  readonly source: QuestionSource;
}

export type QuestionParams = Omit<QuestionSnapshot, 'id'> & { readonly id?: string };

function requireText(field: string, value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') throw new ValidationError(field, `${field} が空です`);
  return value;
}

function optionalText(field: string, value: unknown): string | null {
  if (value === null) return null;
  return requireText(field, value);
}

/**
 * 取り込んだ1問（不変。design.md 2.2）。中身の整合性（選択肢が a〜d の4つ・正答が選択肢のどれか・文が空でない・
 * ID と科目・番号が合う）は作るときに確かめる。分類の名前は教材の中身なので、アプリのコードには持たない
 */
export class Question {
  private constructor(
    readonly id: QuestionId,
    readonly subject: SubjectCode,
    readonly number: number,
    readonly majorCategory: string,
    readonly minorCategory: string,
    readonly difficulty: Difficulty,
    readonly stem: string,
    readonly choices: readonly Choice[],
    readonly correctKey: ChoiceKey,
    readonly overallExplanation: string,
    readonly syllabusNote: string | null,
    readonly reference: string | null,
    readonly source: QuestionSource,
  ) {}

  /** 検証して作る。合わなければ ValidationError（文言に教材の文は入れない） */
  static create(params: QuestionParams): Question {
    if (!isSubjectCode(params.subject)) throw new ValidationError('subject', '科目コードが違います');
    const id = QuestionId.of(params.subject, params.number);
    if (params.id !== undefined && params.id !== id) throw new ValidationError('id', `ID が科目・番号と合いません（${params.id}）`);
    if (!isDifficulty(params.difficulty)) throw new ValidationError('difficulty', '難易度が違います');
    if (params.source !== 'textbook' && params.source !== 'added') throw new ValidationError('source', '出どころが違います');

    if (params.choices.length !== CHOICE_KEYS.length) {
      throw new ValidationError('choices', `選択肢が ${params.choices.length} つです（4つ必要）`);
    }
    const choices = params.choices.map((choice, index): Choice => {
      if (choice.key !== CHOICE_KEYS[index]) throw new ValidationError('choices', '選択肢の記号が a〜d の順になっていません');
      return Object.freeze({
        key: choice.key,
        text: requireText(`choices.${choice.key}.text`, choice.text),
        explanation: requireText(`choices.${choice.key}.explanation`, choice.explanation),
      });
    });
    if (!isChoiceKey(params.correctKey)) throw new ValidationError('correctKey', '正答の記号が違います');

    return new Question(
      id,
      params.subject,
      params.number,
      requireText('majorCategory', params.majorCategory),
      requireText('minorCategory', params.minorCategory),
      params.difficulty,
      requireText('stem', params.stem),
      Object.freeze(choices),
      params.correctKey,
      requireText('overallExplanation', params.overallExplanation),
      optionalText('syllabusNote', params.syllabusNote),
      optionalText('reference', params.reference),
      params.source,
    );
  }

  isCorrect(key: ChoiceKey): boolean {
    return key === this.correctKey;
  }

  choice(key: ChoiceKey): Choice {
    return this.choices[CHOICE_KEYS.indexOf(key)] as Choice;
  }

  toSnapshot(): QuestionSnapshot {
    return {
      id: this.id,
      subject: this.subject,
      number: this.number,
      majorCategory: this.majorCategory,
      minorCategory: this.minorCategory,
      difficulty: this.difficulty,
      stem: this.stem,
      choices: this.choices.map((c) => ({ ...c })),
      correctKey: this.correctKey,
      overallExplanation: this.overallExplanation,
      syllabusNote: this.syllabusNote,
      reference: this.reference,
      source: this.source,
    };
  }
}
