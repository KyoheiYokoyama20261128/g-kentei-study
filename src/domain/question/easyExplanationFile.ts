import { ValidationError } from '../shared/errors';
import { certificationOfQuestion, type CertificationCode } from './Certification';
import { isChoiceKey, type ChoiceKey } from './ChoiceKey';
import { EasyExplanation } from './EasyExplanation';
import { isPackId } from './ImportedPack';
import { QUESTION_PACK_FORMAT } from './questionPack';
import { QuestionId } from './QuestionId';

/**
 * やさしい解説ファイル（`.gke.json`）の形式と検証（design.md 4.9）。純粋な関数にし、アプリの取り込み（S6）と
 * `npm run check:pack` で同じものを使う。**問題点に教材の文は入れない**（問題 ID・何件目か・項目の名前と種類だけ。CLAUDE.md）
 */

export const EASY_EXPLANATION_FORMAT = 'g-kentei-study/explanations';
export const EASY_EXPLANATION_SCHEMA_VERSION = 1;
export const EASY_EXPLANATION_FILE_SUFFIX = '.gke.json';

/** ファイルの単位の問題点（1つでもあれば保存しない） */
export type EasyFileIssue =
  | { readonly kind: 'not-json' }
  | { readonly kind: 'not-object' }
  | { readonly kind: 'format' }
  | { readonly kind: 'newer-version'; readonly version: number }
  | { readonly kind: 'version' }
  | { readonly kind: 'file-id' }
  | { readonly kind: 'title' }
  | { readonly kind: 'created-at' }
  | { readonly kind: 'no-items' };

/** 1件の問題点（その件は保存しない） */
export const EASY_ITEM_PROBLEM_KINDS = ['not-object', 'id-format', 'other-certification', 'duplicate-id', 'invalid-field', 'correct-key-mismatch'] as const;
export type EasyItemProblemKind = (typeof EASY_ITEM_PROBLEM_KINDS)[number];

export interface EasyItemProblem {
  readonly index: number;
  /** 問題 ID（ID の形のときだけ。それ以外は null で、画面では「n件目」） */
  readonly id: string | null;
  readonly kind: EasyItemProblemKind;
  /** invalid-field の項目の名前（例 `terms.0.meaning`）。ほかは null */
  readonly field: string | null;
}

export interface EasyExplanationFileReport {
  readonly fileId: string | null;
  readonly title: string | null;
  /** ファイルにある件数 */
  readonly totalCount: number;
  /** 合格したやさしい解説（ファイルの順）。保存するのはこれだけ */
  readonly explanations: readonly EasyExplanation[];
  readonly problems: readonly EasyItemProblem[];
  readonly issues: readonly EasyFileIssue[];
  canSave(): boolean;
  isComplete(): boolean;
}

/** S6 で選んだ JSON のファイルの種類（`format` で分ける。どちらでもなければ追加問題ファイルとして検証する） */
export type JsonFileKind = 'questions' | 'explanations';

/** JSON の文字列の種類（読めなければ questions。その検証で「JSON として読めません」になる） */
export function detectJsonFileKind(text: string): JsonFileKind {
  try {
    const raw: unknown = JSON.parse(text.replace(/^\uFEFF/, ''));
    if (isRecord(raw) && raw.format === EASY_EXPLANATION_FORMAT) return 'explanations';
    if (isRecord(raw) && raw.format === QUESTION_PACK_FORMAT) return 'questions';
  } catch {
    // 読めなければ下へ
  }
  return 'questions';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

const LABEL_PATTERN = /^[A-Za-z]{1,4}\d{0,4}-\d{1,6}$/;

function buildReport(
  fields: Partial<Pick<EasyExplanationFileReport, 'fileId' | 'title' | 'totalCount' | 'explanations' | 'problems'>>,
  issues: readonly EasyFileIssue[],
): EasyExplanationFileReport {
  const explanations = fields.explanations ?? [];
  const problems = fields.problems ?? [];
  return {
    fileId: fields.fileId ?? null,
    title: fields.title ?? null,
    totalCount: fields.totalCount ?? 0,
    explanations,
    problems,
    issues,
    canSave: () => issues.length === 0 && explanations.length > 0,
    isComplete: () => issues.length === 0 && explanations.length > 0 && problems.length === 0,
  };
}

/** 1件を確かめる。fileId が読めなければ仮の ID で形だけ見る（ファイルの問題点があるので保存はしない） */
function checkItem(
  raw: unknown,
  index: number,
  fileId: string,
  importedAt: Date,
  correctKeys: ReadonlyMap<string, ChoiceKey>,
  selected: CertificationCode | null,
): EasyItemProblem | EasyExplanation {
  const problem = (kind: EasyItemProblemKind, id: string | null, field: string | null = null): EasyItemProblem => ({
    index,
    id: id !== null && LABEL_PATTERN.test(id) ? id : null,
    kind,
    field,
  });
  if (!isRecord(raw)) return problem('not-object', null);
  const id = typeof raw.questionId === 'string' ? raw.questionId : null;
  if (id === null || !QuestionId.isValid(id)) return problem('id-format', id);
  if (selected !== null && certificationOfQuestion(id) !== selected) return problem('other-certification', id);
  let explanation: EasyExplanation;
  try {
    explanation = EasyExplanation.create({
      questionId: id,
      correctKey: raw.correctKey as ChoiceKey,
      body: raw.body as string,
      // 無ければ null（ひとことポイントは省ける）
      point: (raw.point ?? null) as string | null,
      terms: (raw.terms ?? []) as EasyExplanation['terms'],
      fileId,
      importedAt,
    });
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    return problem('invalid-field', id, error.field);
  }
  const stored = correctKeys.get(id);
  if (stored !== undefined && isChoiceKey(stored) && stored !== explanation.correctKey) return problem('correct-key-mismatch', id);
  return explanation;
}

/** 形の確かめに使う仮の ID（fileId が読めないときだけ。保存はしない） */
const PLACEHOLDER_FILE_ID = '00000000-0000-4000-8000-000000000000';

/**
 * 読み込んだ JSON を検証する（design.md 4.9）。correctKeys は取り込み済みの問題の正答の記号（正答が違うものを断る。
 * まだ取り込んでいない問題は見ない）。selected はいま選んでいる資格（違う資格の問題を断る。null なら見ない）。importedAt は保存するときの日時
 */
export function validateEasyExplanationFile(
  raw: unknown,
  importedAt: Date,
  correctKeys: ReadonlyMap<string, ChoiceKey> = new Map(),
  selected: CertificationCode | null = null,
): EasyExplanationFileReport {
  if (!isRecord(raw)) return buildReport({}, [{ kind: 'not-object' }]);
  if (raw.format !== EASY_EXPLANATION_FORMAT) return buildReport({}, [{ kind: 'format' }]);
  const version = raw.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return buildReport({}, [{ kind: 'version' }]);
  if (version > EASY_EXPLANATION_SCHEMA_VERSION) return buildReport({}, [{ kind: 'newer-version', version }]);

  const issues: EasyFileIssue[] = [];
  const fileId = nonEmptyString(raw.fileId) && isPackId(raw.fileId) ? raw.fileId.toLowerCase() : null;
  if (fileId === null) issues.push({ kind: 'file-id' });
  if (!nonEmptyString(raw.title)) issues.push({ kind: 'title' });
  if (!nonEmptyString(raw.createdAt) || Number.isNaN(new Date(raw.createdAt).getTime())) issues.push({ kind: 'created-at' });
  if (!Array.isArray(raw.items) || raw.items.length === 0) issues.push({ kind: 'no-items' });

  const list: readonly unknown[] = Array.isArray(raw.items) ? raw.items : [];
  const checked = list.map((item, index) => checkItem(item, index, fileId ?? PLACEHOLDER_FILE_ID, importedAt, correctKeys, selected));
  // 同じ問題が2回出たら、どちらが正しいか分からないので両方とも保存しない
  const ids = checked.flatMap((c) => (c instanceof EasyExplanation ? [c.questionId] : []));
  const duplicated = new Set(ids.filter((id, i) => ids.indexOf(id) !== i));
  const explanations: EasyExplanation[] = [];
  const problems: EasyItemProblem[] = [];
  checked.forEach((c, index) => {
    if (!(c instanceof EasyExplanation)) problems.push(c);
    else if (duplicated.has(c.questionId)) problems.push({ index, id: c.questionId, kind: 'duplicate-id', field: null });
    else explanations.push(c);
  });
  return buildReport(
    { fileId, title: nonEmptyString(raw.title) ? raw.title : null, totalCount: list.length, explanations, problems },
    issues,
  );
}

/** ファイルの文字列から検証する（JSON として読めなければ not-json。先頭の BOM は外す） */
export function readEasyExplanationFile(
  text: string,
  importedAt: Date,
  correctKeys: ReadonlyMap<string, ChoiceKey> = new Map(),
  selected: CertificationCode | null = null,
): EasyExplanationFileReport {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return buildReport({}, [{ kind: 'not-json' }]);
  }
  return validateEasyExplanationFile(raw, importedAt, correctKeys, selected);
}
