import { describe, expect, it } from 'vitest';
import { ValidationError } from '../shared/errors';
import { isPackCode, packCodeNumber, QuestionId } from './QuestionId';

describe('QuestionId', () => {
  it('科目コードと番号から GK02-0003 の形を作る', () => {
    expect(QuestionId.of('GK02', 3)).toBe('GK02-0003');
    expect(QuestionId.of('GK06', 150)).toBe('GK06-0150');
  });

  it('番号は 1〜9999 の整数だけ', () => {
    expect(() => QuestionId.of('GK01', 0)).toThrow(ValidationError);
    expect(() => QuestionId.of('GK01', 10000)).toThrow(ValidationError);
    expect(() => QuestionId.of('GK01', 1.5)).toThrow(ValidationError);
  });

  it('文字列から読み、形が違えば ValidationError', () => {
    expect(QuestionId.parse('GK04-0120')).toBe('GK04-0120');
    for (const text of ['GK07-0001', 'GK02-003', 'gk02-0003', 'GK02-0000', 'GK02_0003', ' GK02-0003']) {
      expect(() => QuestionId.parse(text), text).toThrow(ValidationError);
      expect(QuestionId.isValid(text), text).toBe(false);
    }
    expect(QuestionId.isValid('GK01-0001')).toBe(true);
  });

  it('spreadIndex: 組は ID だけで決まり、1冊の続いた番号は均等に分かれる。科目ごとに始まりがずれる', () => {
    const counts = new Array<number>(10).fill(0);
    for (let n = 1; n <= 150; n++) counts[QuestionId.spreadIndex(QuestionId.of('GK02', n), 10)]! += 1;
    expect(counts).toEqual(new Array(10).fill(15));
    expect(QuestionId.spreadIndex(QuestionId.of('GK02', 3), 10)).toBe(7);
    expect(QuestionId.spreadIndex(QuestionId.of('GK03', 3), 10)).toBe(8);
    expect(QuestionId.spreadIndex(QuestionId.parse('T1-0001'), 1)).toBe(0);
  });

  it('科目と番号を取り出せる', () => {
    const id = QuestionId.parse('GK03-0042');
    expect(QuestionId.subjectOf(id)).toBe('GK03');
    expect(QuestionId.codeOf(id)).toBe('GK03');
    expect(QuestionId.numberOf(id)).toBe(42);
    expect(QuestionId.isAdded(id)).toBe(false);
  });

  it('科目 → 番号の順に並べる', () => {
    const ids = ['GK02-0010', 'GK01-0150', 'GK02-0002'].map(QuestionId.parse);
    expect([...ids].sort(QuestionId.compare)).toEqual(['GK01-0150', 'GK02-0002', 'GK02-0010']);
  });

  describe('追加した問題（T1-0001。design.md 4.8）', () => {
    it('記号と番号から作り、文字列からも読める', () => {
      expect(QuestionId.added('T1', 1)).toBe('T1-0001');
      expect(QuestionId.added('T12', 345)).toBe('T12-0345');
      expect(QuestionId.parse('T3-0007')).toBe('T3-0007');
      expect(QuestionId.isValid('T999-9999')).toBe(true);
    });

    it('記号は T と数字（0 で始まらない・3桁まで）、番号は 1〜9999', () => {
      for (const code of ['T0', 'T01', 'T1000', 'X1', 't1', 'T', 'GK01']) {
        expect(() => QuestionId.added(code, 1), code).toThrow(ValidationError);
        expect(isPackCode(code), code).toBe(false);
      }
      expect(() => QuestionId.added('T1', 0)).toThrow(ValidationError);
      for (const text of ['T1-0000', 'T1-001', 'T01-0001', 'T1_0001', 'T1-0001 ']) {
        expect(() => QuestionId.parse(text), text).toThrow(ValidationError);
        expect(QuestionId.isValid(text), text).toBe(false);
      }
      expect(isPackCode('T1')).toBe(true);
      expect(packCodeNumber('T12')).toBe(12);
    });

    it('ID に科目は無い（subjectOf は null）。記号と番号は取り出せる', () => {
      const id = QuestionId.parse('T12-0042');
      expect(QuestionId.isAdded(id)).toBe(true);
      expect(QuestionId.subjectOf(id)).toBeNull();
      expect(QuestionId.codeOf(id)).toBe('T12');
      expect(QuestionId.numberOf(id)).toBe(42);
    });

    it('教材の問題の後に、記号の数字 → 番号の順に並べる（T2 は T10 より前）', () => {
      const ids = ['T10-0001', 'GK06-0150', 'T2-0010', 'T2-0002', 'GK01-0001'].map(QuestionId.parse);
      expect([...ids].sort(QuestionId.compare)).toEqual(['GK01-0001', 'GK06-0150', 'T2-0002', 'T2-0010', 'T10-0001']);
    });
  });
});

describe('情報セキュリティマネジメント試験の問題（S1-0001。PR 35）', () => {
  it('記号は S と数字。G検定の追加した問題とは混ざらない並びになる', () => {
    expect(QuestionId.added('S1', 2)).toBe('S1-0002');
    expect(QuestionId.parse('S12-0003')).toBe('S12-0003');
    for (const text of ['S0-0001', 'S01-0001', 'U1-0001', 'SG01-0001']) expect(() => QuestionId.parse(text)).toThrow(ValidationError);
    const ids = ['T1-0001', 'S10-0001', 'S2-0002', 'S2-0001'].map((id) => QuestionId.parse(id));
    expect([...ids].sort(QuestionId.compare)).toEqual(['S2-0001', 'S2-0002', 'S10-0001', 'T1-0001']);
  });

  it('教材の PDF の問題の ID は G検定の科目だけ', () => {
    expect(() => QuestionId.of('SG01', 1)).toThrow(ValidationError);
  });
});
