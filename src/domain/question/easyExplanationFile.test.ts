import { describe, expect, it } from 'vitest';
import { fictionalEasyFile, fictionalEasyFileText } from '../../testing/fictionalEasyExplanations';
import { fictionalPackText } from '../../testing/fictionalPack';
import type { ChoiceKey } from './ChoiceKey';
import { EASY_TERMS_MAX_COUNT, easyExplanationFor } from './EasyExplanation';
import { detectJsonFileKind, readEasyExplanationFile, validateEasyExplanationFile } from './easyExplanationFile';
import { QuestionId } from './QuestionId';

const NOW = new Date('2026-12-20T03:00:00.000Z');
const ITEMS = [
  { questionId: 'GK01-0001', correctKey: 'c' as const },
  { questionId: 'T1-0002', correctKey: 'a' as const },
];

describe('やさしい解説ファイルの検証（design.md 4.9）', () => {
  it('正しいファイルは全件合格し、中身をそのまま持つ', () => {
    const report = readEasyExplanationFile(fictionalEasyFileText(ITEMS), NOW);
    expect(report.issues).toEqual([]);
    expect(report.problems).toEqual([]);
    expect(report.isComplete()).toBe(true);
    expect(report.totalCount).toBe(2);
    const [first] = report.explanations;
    expect(first!.questionId).toBe('GK01-0001');
    expect(first!.correctKey).toBe('c');
    expect(first!.point).toBe('架空のひとことポイント（GK01-0001）');
    expect(first!.terms).toHaveLength(1);
    expect(first!.importedAt).toEqual(NOW);
  });

  it('ファイルの形が違えば保存できない（JSON でない・format・新しい版・fileId・項目なし）', () => {
    expect(readEasyExplanationFile('{', NOW).issues).toEqual([{ kind: 'not-json' }]);
    expect(validateEasyExplanationFile([], NOW).issues).toEqual([{ kind: 'not-object' }]);
    expect(validateEasyExplanationFile({ ...fictionalEasyFile(ITEMS), format: 'x' }, NOW).issues).toEqual([{ kind: 'format' }]);
    expect(validateEasyExplanationFile({ ...fictionalEasyFile(ITEMS), schemaVersion: 2 }, NOW).issues).toEqual([{ kind: 'newer-version', version: 2 }]);
    const broken = validateEasyExplanationFile({ ...fictionalEasyFile(ITEMS), fileId: 'x', title: ' ', createdAt: 'x', items: [] }, NOW);
    expect(broken.issues.map((i) => i.kind)).toEqual(['file-id', 'title', 'created-at', 'no-items']);
    expect(broken.canSave()).toBe(false);
  });

  it('不合格の件は保存せず、合格した件は保存できる（問題点は ID と項目の名前だけ）', () => {
    const file = fictionalEasyFile([...ITEMS, { questionId: 'GK02-0003', correctKey: 'b' }]);
    const items = [
      { ...file.items[0]!, body: '' },
      { ...file.items[1]!, terms: Array.from({ length: EASY_TERMS_MAX_COUNT + 1 }, () => ({ term: 'x', meaning: 'y' })) },
      file.items[2]!,
      { ...file.items[2]!, questionId: '架空の番号' },
      'x',
    ];
    const report = validateEasyExplanationFile({ ...file, items }, NOW);
    expect(report.canSave()).toBe(true);
    expect(report.isComplete()).toBe(false);
    expect(report.explanations.map((e) => e.questionId)).toEqual(['GK02-0003']);
    expect(report.problems).toEqual([
      { index: 0, id: 'GK01-0001', kind: 'invalid-field', field: 'body' },
      { index: 1, id: 'T1-0002', kind: 'invalid-field', field: 'terms' },
      { index: 3, id: null, kind: 'id-format', field: null },
      { index: 4, id: null, kind: 'not-object', field: null },
    ]);
  });

  it('同じ問題が2つあれば両方とも保存しない', () => {
    const report = readEasyExplanationFile(fictionalEasyFileText([ITEMS[0]!, ITEMS[0]!]), NOW);
    expect(report.explanations).toEqual([]);
    expect(report.problems.map((p) => p.kind)).toEqual(['duplicate-id', 'duplicate-id']);
    expect(report.canSave()).toBe(false);
  });

  it('取り込み済みの問題と正答の記号が違えば不合格。まだ取り込んでいない問題は保存できる', () => {
    const correctKeys = new Map<string, ChoiceKey>([['GK01-0001', 'd']]);
    const report = readEasyExplanationFile(fictionalEasyFileText(ITEMS), NOW, correctKeys);
    expect(report.problems).toEqual([{ index: 0, id: 'GK01-0001', kind: 'correct-key-mismatch', field: null }]);
    expect(report.explanations.map((e) => e.questionId)).toEqual(['T1-0002']);
  });

  it('ひとことポイント・用語は省ける', () => {
    const file = fictionalEasyFile([ITEMS[0]!]);
    const rest: Record<string, unknown> = { ...file.items[0]! };
    delete rest.point;
    delete rest.terms;
    const report = validateEasyExplanationFile({ ...file, items: [rest] }, NOW);
    expect(report.isComplete()).toBe(true);
    expect(report.explanations[0]!.point).toBeNull();
    expect(report.explanations[0]!.terms).toEqual([]);
  });

  it('JSON のファイルの種類を format で分ける', () => {
    expect(detectJsonFileKind(fictionalEasyFileText(ITEMS))).toBe('explanations');
    expect(detectJsonFileKind(fictionalPackText())).toBe('questions');
    expect(detectJsonFileKind('{')).toBe('questions');
    expect(detectJsonFileKind('{"format":"x"}')).toBe('questions');
  });
});

describe('easyExplanationFor', () => {
  it('同じ問題で正答の記号が同じときだけ出す', () => {
    const [explanation] = readEasyExplanationFile(fictionalEasyFileText([ITEMS[0]!]), NOW).explanations;
    const map = new Map([[explanation!.questionId, explanation!]]);
    const id = QuestionId.parse('GK01-0001');
    expect(easyExplanationFor({ id, correctKey: 'c' }, map)).toBe(explanation);
    expect(easyExplanationFor({ id, correctKey: 'a' }, map)).toBeNull();
    expect(easyExplanationFor({ id: QuestionId.parse('GK01-0002'), correctKey: 'c' }, map)).toBeNull();
  });
});
