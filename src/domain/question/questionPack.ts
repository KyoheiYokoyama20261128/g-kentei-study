import { ValidationError } from '../shared/errors';
import { certificationOfPackCode, type CertificationCode } from './Certification';
import { ImportedPack, isPackId } from './ImportedPack';
import { Question, type Choice, type QuestionParams } from './Question';
import { isPackCode, packCodeLetter, packCodeNumber, QuestionId } from './QuestionId';
import type { SubjectCode } from './SubjectCode';

/**
 * 追加問題ファイル（`.gkq.json`）の形式と検証（design.md 4.8）。純粋な関数にし、アプリの取り込み（S6）と
 * `npm run check:pack`（Claude がファイルを作ったときの手元の確認）で同じものを使う。
 * **問題点に教材の文は入れない**（問題の ID・何問目か・項目の名前と種類だけ。CLAUDE.md）
 */

export const QUESTION_PACK_FORMAT = 'g-kentei-study/questions';
/** 追加問題ファイルとして読むファイルの名前か（`.json` で終わる。iPhone の「ファイル」で名前の後ろに番号が付いても読めるよう、`.gkq` は見ない） */
export function isPackFileName(fileName: string): boolean {
  return /\.json$/i.test(fileName.trim());
}

/** 今の形式の版（これより新しい版のファイルは読まない） */
export const QUESTION_PACK_SCHEMA_VERSION = 1;
/** 追加問題ファイルの名前の終わり */
export const QUESTION_PACK_FILE_SUFFIX = '.gkq.json';

/** ファイルの単位の問題点（1つでもあれば保存しない） */
export type PackIssue =
  | { readonly kind: 'not-json' }
  | { readonly kind: 'not-object' }
  /** format が違う（追加問題ファイルではない） */
  | { readonly kind: 'format' }
  /** アプリより新しい版のファイル */
  | { readonly kind: 'newer-version'; readonly version: number }
  | { readonly kind: 'version' }
  | { readonly kind: 'pack-id' }
  | { readonly kind: 'code' }
  | { readonly kind: 'title' }
  | { readonly kind: 'created-at' }
  | { readonly kind: 'no-questions' }
  /** 同じ記号を別のファイル（別の packId）がすでに使っている */
  | { readonly kind: 'code-in-use'; readonly code: string }
  /** 同じファイル（packId）を前は別の記号で取り込んだ */
  | { readonly kind: 'code-changed'; readonly code: string }
  /** いま選んでいる資格と違う資格のファイル（記号の文字で分かる。PR 35） */
  | { readonly kind: 'other-certification'; readonly certification: CertificationCode };

export type PackIssueKind = PackIssue['kind'];

/** 問題の単位の問題点（1つでもあれば、その問題は保存しない） */
export const PACK_PROBLEM_KINDS = ['not-object', 'id-format', 'textbook-id', 'id-code', 'duplicate-id', 'invalid-field'] as const;
export type PackProblemKind = (typeof PACK_PROBLEM_KINDS)[number];

export interface PackProblem {
  /** ファイルの中の位置（0 から） */
  readonly index: number;
  /** 問題の ID（ID の形の文字だけ。それ以外は null で、画面では「n問目」） */
  readonly id: string | null;
  readonly kind: PackProblemKind;
  /** invalid-field の項目の名前（例 `choices.b.explanation`）。ほかは null */
  readonly field: string | null;
}

/** 検証の結果（保存の前） */
export interface QuestionPackReport {
  readonly packId: string | null;
  readonly code: string | null;
  readonly title: string | null;
  /** ファイルにある問題の数 */
  readonly totalCount: number;
  /** 合格した問題（ファイルの順）。保存するのはこれだけ */
  readonly questions: readonly Question[];
  readonly problems: readonly PackProblem[];
  readonly issues: readonly PackIssue[];
  /** ファイルの問題点が無く、保存できる問題が1問以上ある */
  canSave(): boolean;
  /** 保存できて、不合格の問題も無い */
  isComplete(): boolean;
}

/** 問題点の行に出してよい ID の形（教材の文が混ざらないよう、英数字と - だけの短いもの） */
const LABEL_PATTERN = /^[A-Za-z]{1,4}\d{0,4}-\d{1,6}$/;
const TEXTBOOK_ID_PATTERN = /^GK\d{2}-\d{4}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

/** 1問の欄をそのまま Question の引数にする（形の細かい確かめは Question.create。合わなければ ValidationError） */
function toParams(raw: Record<string, unknown>, id: QuestionId): QuestionParams {
  const choices = raw.choices;
  if (!Array.isArray(choices)) throw new ValidationError('choices', '選択肢が配列ではありません');
  return {
    id,
    subject: raw.subject as SubjectCode,
    number: QuestionId.numberOf(id),
    majorCategory: raw.majorCategory as string,
    minorCategory: raw.minorCategory as string,
    difficulty: raw.difficulty as QuestionParams['difficulty'],
    stem: raw.stem as string,
    choices: choices.map((choice: unknown, i): Choice => {
      if (!isRecord(choice)) throw new ValidationError(`choices.${i}`, '選択肢の形が違います');
      return { key: choice.key, text: choice.text, explanation: choice.explanation } as Choice;
    }),
    correctKey: raw.correctKey as QuestionParams['correctKey'],
    overallExplanation: raw.overallExplanation as string,
    // 無ければ null（シラバスの行は追加した問題には無くてよい）
    syllabusNote: (raw.syllabusNote ?? null) as string | null,
    reference: (raw.reference ?? null) as string | null,
    source: 'added',
  };
}

export type PackConflict = Extract<PackIssue, { kind: 'code-in-use' | 'code-changed' }>;

/** 取り込み済みのファイルとの重なり（記号は別のファイルと重ねない。同じファイルの記号は変えない） */
export function packConflicts(packId: string, code: string, imported: readonly Pick<ImportedPack, 'packId' | 'code'>[]): PackConflict[] {
  const id = packId.toLowerCase();
  const issues: PackConflict[] = [];
  const sameCode = imported.find((p) => p.code === code);
  if (sameCode !== undefined && sameCode.packId !== id) issues.push({ kind: 'code-in-use', code });
  const samePack = imported.find((p) => p.packId === id);
  if (samePack !== undefined && samePack.code !== code) issues.push({ kind: 'code-changed', code: samePack.code });
  return issues;
}

function fileIssues(raw: Record<string, unknown>, imported: readonly ImportedPack[], selected: CertificationCode | null): PackIssue[] {
  const issues: PackIssue[] = [];
  const packId = raw.packId;
  const code = raw.code;
  if (!nonEmptyString(packId) || !isPackId(packId)) issues.push({ kind: 'pack-id' });
  if (!nonEmptyString(code) || !isPackCode(code)) issues.push({ kind: 'code' });
  else if (selected !== null && certificationOfPackCode(code) !== selected) issues.push({ kind: 'other-certification', certification: certificationOfPackCode(code) });
  if (!nonEmptyString(raw.title)) issues.push({ kind: 'title' });
  if (!nonEmptyString(raw.createdAt) || Number.isNaN(new Date(raw.createdAt).getTime())) issues.push({ kind: 'created-at' });
  if (!Array.isArray(raw.questions) || raw.questions.length === 0) issues.push({ kind: 'no-questions' });
  if (issues.length === 0) issues.push(...packConflicts(packId as string, code as string, imported));
  return issues;
}

/** 1問を確かめる（ID の形・記号。中身は Question.create）。問題点か、合格した問題 */
function checkQuestion(raw: unknown, index: number, code: string | null): PackProblem | Question {
  const problem = (kind: PackProblemKind, id: string | null, field: string | null = null): PackProblem => ({
    index,
    id: id !== null && LABEL_PATTERN.test(id) ? id : null,
    kind,
    field,
  });
  if (!isRecord(raw)) return problem('not-object', null);
  const id = typeof raw.id === 'string' ? raw.id : null;
  if (id !== null && TEXTBOOK_ID_PATTERN.test(id)) return problem('textbook-id', id);
  if (id === null || !QuestionId.isValid(id) || !QuestionId.isAdded(id)) return problem('id-format', id);
  if (code !== null && QuestionId.codeOf(id) !== code) return problem('id-code', id);
  try {
    return Question.create(toParams(raw, id));
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    return problem('invalid-field', id, error.field);
  }
}

type ReportFields = Partial<Pick<QuestionPackReport, 'packId' | 'code' | 'title' | 'totalCount' | 'questions' | 'problems'>>;

function buildReport(fields: ReportFields, issues: readonly PackIssue[]): QuestionPackReport {
  const questions = fields.questions ?? [];
  const problems = fields.problems ?? [];
  return {
    packId: fields.packId ?? null,
    code: fields.code ?? null,
    title: fields.title ?? null,
    totalCount: fields.totalCount ?? 0,
    questions,
    problems,
    issues,
    canSave: () => issues.length === 0 && questions.length > 0,
    isComplete: () => issues.length === 0 && questions.length > 0 && problems.length === 0,
  };
}

/**
 * 読み込んだ JSON を検証する（design.md 4.8）。imported は取り込み済みのファイル（記号の重なりを断る）。
 * selected はいま選んでいる資格（違う資格のファイルを断る。null なら見ない＝`npm run check:pack`）。
 * ファイルの問題点があれば保存しない。問題ごとの問題点がある問題は保存せず、合格した問題は保存できる（4.5 と同じ）
 */
export function validateQuestionPack(raw: unknown, imported: readonly ImportedPack[] = [], selected: CertificationCode | null = null): QuestionPackReport {
  if (!isRecord(raw)) return buildReport({}, [{ kind: 'not-object' }]);
  if (raw.format !== QUESTION_PACK_FORMAT) return buildReport({}, [{ kind: 'format' }]);
  const version = raw.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return buildReport({}, [{ kind: 'version' }]);
  // 新しい版のファイルは形が変わっているかもしれないので、中は読まない
  if (version > QUESTION_PACK_SCHEMA_VERSION) return buildReport({}, [{ kind: 'newer-version', version }]);

  const issues = fileIssues(raw, imported, selected);
  const code = typeof raw.code === 'string' && isPackCode(raw.code) ? raw.code : null;
  const list: readonly unknown[] = Array.isArray(raw.questions) ? raw.questions : [];
  const checked = list.map((item, index) => checkQuestion(item, index, code));
  // 同じ ID が2回出たら、どちらが正しいか分からないので両方とも保存しない
  const ids = checked.flatMap((c) => (c instanceof Question ? [c.id] : []));
  const duplicated = new Set(ids.filter((id, i) => ids.indexOf(id) !== i));
  const questions: Question[] = [];
  const problems: PackProblem[] = [];
  checked.forEach((c, index) => {
    if (!(c instanceof Question)) problems.push(c);
    else if (duplicated.has(c.id)) problems.push({ index, id: c.id, kind: 'duplicate-id', field: null });
    else questions.push(c);
  });
  return buildReport(
    {
      packId: typeof raw.packId === 'string' && isPackId(raw.packId) ? raw.packId.toLowerCase() : null,
      code,
      title: nonEmptyString(raw.title) ? raw.title : null,
      totalCount: list.length,
      questions,
      problems,
    },
    issues,
  );
}

/** ファイルの文字列から検証する（JSON として読めなければ not-json。先頭の BOM は外す） */
export function readQuestionPack(text: string, imported: readonly ImportedPack[] = [], selected: CertificationCode | null = null): QuestionPackReport {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return buildReport({}, [{ kind: 'not-json' }]);
  }
  return validateQuestionPack(raw, imported, selected);
}

/** 検証の結果から、保存するファイルの情報を作る（保存できる結果だけ。problemCount は今回保存しなかった問題の数） */
export function packFromReport(report: QuestionPackReport, importedAt: Date): ImportedPack {
  if (!report.canSave() || report.packId === null || report.code === null || report.title === null) {
    throw new ValidationError('pack', '保存できない追加問題ファイルです');
  }
  return ImportedPack.create({
    packId: report.packId,
    code: report.code,
    title: report.title,
    questionCount: report.questions.length,
    problemCount: report.totalCount - report.questions.length,
    importedAt,
  });
}

/**
 * 次に作るファイルの記号（その資格の使った記号の数字のいちばん大きいものの次。無ければ T1。情報セキュリティマネジメント試験は S1）。
 * 使った記号は、取り込み済みのファイルの記号と、学習記録に残っている追加した問題の記号（`packCodesOf`）。
 * 消したファイルの記号を別のファイルに使うと、前の問題への回答が新しい問題に結びついてしまうので、記録に残る記号も避ける
 */
export function nextPackCode(usedCodes: readonly string[], certification: CertificationCode = 'g-kentei'): string {
  const letter = certification === 'sg' ? 'S' : 'T';
  const max = usedCodes.reduce((m, code) => Math.max(m, isPackCode(code) && packCodeLetter(code) === letter ? packCodeNumber(code) : 0), 0);
  return `${letter}${max + 1}`;
}

/** 問題 ID の中の追加した問題の記号（重なりなし。教材の問題の ID は入れない） */
export function packCodesOf(ids: readonly QuestionId[]): string[] {
  return [...new Set(ids.filter((id) => QuestionId.isAdded(id)).map((id) => QuestionId.codeOf(id)))];
}

/** 2つ以上ある記号（同じ記号のファイルを2つ選んだ。どちらも保存しない）。並びは最初に出た順 */
export function duplicateCodes(codes: readonly string[]): string[] {
  return [...new Set(codes.filter((c, i) => codes.indexOf(c) !== i))];
}
