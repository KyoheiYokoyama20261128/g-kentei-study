import { ImportedPack } from '../../domain/question/ImportedPack';
import { Question, type Choice } from '../../domain/question/Question';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import { Textbook } from '../../domain/question/Textbook';
import { CorruptDataError } from './errors';
import { asCorrupt, isRecord, parseDate, requireNumber, requireString, requireStringOrNull } from './fieldReaders';

/** IndexedDB の questions のレコード（版1。design.md 3.3）。日時は UTC の ISO 8601 */
export interface QuestionRecord {
  readonly id: string;
  readonly subject: string;
  readonly number: number;
  readonly majorCategory: string;
  readonly minorCategory: string;
  readonly difficulty: string;
  readonly stem: string;
  readonly choices: readonly { readonly key: string; readonly text: string; readonly explanation: string }[];
  readonly correctKey: string;
  readonly overallExplanation: string;
  readonly syllabusNote: string | null;
  readonly reference: string | null;
  readonly source: string;
  /** その問題を取り込んだ日時（同じ ID で置き換えたら新しくなる。前の版のまま残った問題が分かる） */
  readonly importedAt: string;
}

/** IndexedDB の textbooks のレコード（版1） */
export interface TextbookRecord {
  readonly subject: string;
  readonly questionCount: number;
  readonly problemCount: number;
  readonly importedAt: string;
  readonly fileName: string;
}

/** IndexedDB の questionPacks のレコード（版1。ストアは版1で作ってあり、PR 17 で使い始めた。design.md 4.8） */
export interface QuestionPackRecord {
  readonly packId: string;
  readonly code: string;
  readonly title: string;
  readonly questionCount: number;
  readonly problemCount: number;
  readonly importedAt: string;
}

export function questionToRecord(question: Question, importedAt: Date): QuestionRecord {
  const s = question.toSnapshot();
  return {
    id: s.id,
    subject: s.subject,
    number: s.number,
    majorCategory: s.majorCategory,
    minorCategory: s.minorCategory,
    difficulty: s.difficulty,
    stem: s.stem,
    choices: s.choices.map((c) => ({ key: c.key, text: c.text, explanation: c.explanation })),
    correctKey: s.correctKey,
    overallExplanation: s.overallExplanation,
    syllabusNote: s.syllabusNote,
    reference: s.reference,
    source: s.source,
    importedAt: importedAt.toISOString(),
  };
}

function readChoices(raw: Record<string, unknown>): Choice[] {
  const value = raw.choices;
  if (!Array.isArray(value)) throw new CorruptDataError('question.choices が配列ではありません');
  return value.map((item, i) => {
    if (!isRecord(item)) throw new CorruptDataError(`question.choices[${i}] の形式が不正です`);
    const path = `question.choices[${i}]`;
    return { key: requireString(item, 'key', path), text: requireString(item, 'text', path), explanation: requireString(item, 'explanation', path) } as Choice;
  });
}

/** レコード → 問題。形が違えば CorruptDataError（文言は項目の名前だけ） */
export function questionFromRecord(raw: unknown): Question {
  if (!isRecord(raw)) throw new CorruptDataError('question の形式が不正です');
  const path = 'question';
  const params = {
    id: requireString(raw, 'id', path),
    subject: requireString(raw, 'subject', path) as SubjectCode,
    number: requireNumber(raw, 'number', path),
    majorCategory: requireString(raw, 'majorCategory', path),
    minorCategory: requireString(raw, 'minorCategory', path),
    difficulty: requireString(raw, 'difficulty', path),
    stem: requireString(raw, 'stem', path),
    choices: readChoices(raw),
    correctKey: requireString(raw, 'correctKey', path),
    overallExplanation: requireString(raw, 'overallExplanation', path),
    syllabusNote: requireStringOrNull(raw, 'syllabusNote', path),
    reference: requireStringOrNull(raw, 'reference', path),
    source: requireString(raw, 'source', path),
  };
  parseDate(raw, 'importedAt', path);
  return asCorrupt(path, () => Question.create(params as Parameters<typeof Question.create>[0]));
}

export function textbookToRecord(textbook: Textbook): TextbookRecord {
  const s = textbook.toSnapshot();
  return {
    subject: s.subject,
    questionCount: s.questionCount,
    problemCount: s.problemCount,
    importedAt: s.importedAt.toISOString(),
    fileName: s.fileName,
  };
}

export function textbookFromRecord(raw: unknown): Textbook {
  if (!isRecord(raw)) throw new CorruptDataError('textbook の形式が不正です');
  const path = 'textbook';
  return asCorrupt(path, () =>
    Textbook.create({
      subject: requireString(raw, 'subject', path) as SubjectCode,
      questionCount: requireNumber(raw, 'questionCount', path),
      problemCount: requireNumber(raw, 'problemCount', path),
      importedAt: parseDate(raw, 'importedAt', path),
      fileName: requireString(raw, 'fileName', path),
    }),
  );
}

export function packToRecord(pack: ImportedPack): QuestionPackRecord {
  const s = pack.toSnapshot();
  return {
    packId: s.packId,
    code: s.code,
    title: s.title,
    questionCount: s.questionCount,
    problemCount: s.problemCount,
    importedAt: s.importedAt.toISOString(),
  };
}

/** レコード → 取り込んだ追加問題ファイルの情報。形が違えば CorruptDataError（文言は項目の名前だけ） */
export function packFromRecord(raw: unknown): ImportedPack {
  if (!isRecord(raw)) throw new CorruptDataError('questionPack の形式が不正です');
  const path = 'questionPack';
  return asCorrupt(path, () =>
    ImportedPack.create({
      packId: requireString(raw, 'packId', path),
      code: requireString(raw, 'code', path),
      title: requireString(raw, 'title', path),
      questionCount: requireNumber(raw, 'questionCount', path),
      problemCount: requireNumber(raw, 'problemCount', path),
      importedAt: parseDate(raw, 'importedAt', path),
    }),
  );
}
