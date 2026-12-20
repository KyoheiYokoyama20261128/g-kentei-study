import { EasyExplanation } from '../../domain/question/EasyExplanation';
import type { ChoiceKey } from '../../domain/question/ChoiceKey';
import { CorruptDataError } from './errors';
import { asCorrupt, isRecord, parseDate, requireArray, requireString, requireStringOrNull } from './fieldReaders';

/** IndexedDB の easyExplanations のレコード（版3。design.md 3.2・4.9）。教材の言い換えなので端末の中だけ（バックアップに入れない） */
export interface EasyExplanationRecord {
  readonly questionId: string;
  readonly correctKey: string;
  readonly body: string;
  readonly point: string | null;
  readonly terms: readonly { readonly term: string; readonly meaning: string }[];
  readonly fileId: string;
  readonly importedAt: string;
}

export function easyExplanationToRecord(explanation: EasyExplanation): EasyExplanationRecord {
  return {
    questionId: explanation.questionId,
    correctKey: explanation.correctKey,
    body: explanation.body,
    point: explanation.point,
    terms: explanation.terms.map((t) => ({ term: t.term, meaning: t.meaning })),
    fileId: explanation.fileId,
    importedAt: explanation.importedAt.toISOString(),
  };
}

/** レコード → やさしい解説。形が違えば CorruptDataError（文言は項目の名前だけ。中身は入れない） */
export function easyExplanationFromRecord(raw: unknown): EasyExplanation {
  if (!isRecord(raw)) throw new CorruptDataError('easyExplanation の形式が不正です');
  const path = 'easyExplanation';
  const terms = requireArray(raw, 'terms', path).map((t, i) => {
    if (!isRecord(t)) throw new CorruptDataError(`${path}.terms.${i} の形式が不正です`);
    return { term: requireString(t, 'term', `${path}.terms.${i}`), meaning: requireString(t, 'meaning', `${path}.terms.${i}`) };
  });
  const snapshot = {
    questionId: requireString(raw, 'questionId', path),
    correctKey: requireString(raw, 'correctKey', path) as ChoiceKey,
    body: requireString(raw, 'body', path),
    point: requireStringOrNull(raw, 'point', path),
    terms,
    fileId: requireString(raw, 'fileId', path),
    importedAt: parseDate(raw, 'importedAt', path),
  };
  return asCorrupt(path, () => EasyExplanation.create(snapshot));
}
