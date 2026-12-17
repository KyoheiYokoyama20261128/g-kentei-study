import { describe, expect, it } from 'vitest';
import { PACK_PROBLEM_KINDS, readQuestionPack, validateQuestionPack, type PackIssue } from '../../domain/question/questionPack';
import { fictionalPack } from '../../testing/fictionalPack';
import { packCountText, packIssueText, packProblemLines, packTitle } from './packReport';

describe('追加問題ファイルの検証の文言（design.md 4.8）', () => {
  it('問題ごとの行は ID（無ければ何問目か）と理由だけ。教材の文を入れない', () => {
    const pack = fictionalPack({ count: 4 });
    const report = validateQuestionPack({
      ...pack,
      questions: [{ ...pack.questions[0], stem: '' }, pack.questions[1], { ...pack.questions[2], id: '架空の問題文が入った ID' }, { ...pack.questions[3], id: 'GK01-0004' }],
    });
    const lines = packProblemLines(report);
    expect(lines).toEqual([
      'T1-0001 項目が正しくありません（stem）',
      '3問目 ID が「記号-4桁の番号」（T1-0001 など）の形ではありません',
      'GK01-0004 教材の問題の ID の形（GK01-0001 など）は使えません',
    ]);
    for (const line of lines) expect(line).not.toContain('架空');
  });

  it('どの問題点の種類にも文がある', () => {
    for (const kind of PACK_PROBLEM_KINDS) {
      const [line] = packProblemLines({ problems: [{ index: 0, id: 'T1-0001', kind, field: 'stem' }] });
      expect(line, kind).toMatch(/^T1-0001 .+/);
    }
    const issues: PackIssue[] = [
      { kind: 'not-json' },
      { kind: 'not-object' },
      { kind: 'format' },
      { kind: 'newer-version', version: 2 },
      { kind: 'version' },
      { kind: 'pack-id' },
      { kind: 'code' },
      { kind: 'title' },
      { kind: 'created-at' },
      { kind: 'no-questions' },
      { kind: 'code-in-use', code: 'T1' },
      { kind: 'code-changed', code: 'T2' },
    ];
    for (const issue of issues) expect(packIssueText(issue).length, issue.kind).toBeGreaterThan(0);
    expect(packIssueText({ kind: 'code-in-use', code: 'T1' })).toBe('記号 T1 は取り込み済みのほかのファイルが使っています。別の記号で作り直してください');
  });

  it('件数と見出し', () => {
    const report = readQuestionPack(JSON.stringify(fictionalPack({ count: 12 })));
    expect(packCountText(report)).toBe('12問中12問');
    expect(packTitle(report)).toBe('T1 架空の教科書 T1');
    expect(packTitle(readQuestionPack('{'))).toBeNull();
  });
});
