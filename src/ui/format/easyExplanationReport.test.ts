import { describe, expect, it } from 'vitest';
import { easyCountText, easyIssueText, easyProblemLines, easyStoredText } from './easyExplanationReport';
import { saveLabel, savedCountText } from './importReport';

describe('やさしい解説ファイルの文言（design.md 4.9）', () => {
  it('問題点は ID・何件目か・項目の名前だけ', () => {
    expect(
      easyProblemLines({
        problems: [
          { index: 4, id: null, kind: 'id-format', field: null },
          { index: 0, id: 'GK01-0001', kind: 'invalid-field', field: 'body' },
          { index: 2, id: 'GK01-0003', kind: 'correct-key-mismatch', field: null },
        ],
      }),
    ).toEqual([
      'GK01-0001 項目が正しくありません（body）',
      'GK01-0003 取り込み済みの問題と正答の記号（correctKey）が違います',
      '5件目 問題 ID（questionId）の形が正しくありません',
    ]);
    expect(easyIssueText({ kind: 'newer-version', version: 2 })).toContain('新しい版（2）');
    expect(easyCountText({ totalCount: 20, explanations: new Array(18) })).toBe('20件中18件');
    expect(easyStoredText(20)).toBe('やさしい解説 20問ぶん');
  });

  it('保存する数にやさしい解説を足す（問題が無ければ問題の数は出さない）', () => {
    expect(savedCountText({ textbooks: 0, packs: 0, questions: 0, explanations: 20 })).toBe('やさしい解説20問ぶん');
    expect(savedCountText({ textbooks: 0, packs: 1, questions: 12, explanations: 12 })).toBe('追加1件・12問・やさしい解説12問ぶん');
    expect(saveLabel({ textbooks: 0, packs: 0, questions: 0, explanations: 3 })).toBe('保存する（やさしい解説3問ぶん）');
    expect(saveLabel({ textbooks: 0, packs: 0, questions: 0, explanations: 0 })).toBe('保存できる教材がありません');
  });
});
