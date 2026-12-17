import { describe, expect, it } from 'vitest';
import { ValidationError } from '../shared/errors';
import { QuestionId } from './QuestionId';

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

  it('科目と番号を取り出せる', () => {
    const id = QuestionId.parse('GK03-0042');
    expect(QuestionId.subjectOf(id)).toBe('GK03');
    expect(QuestionId.numberOf(id)).toBe(42);
  });

  it('科目 → 番号の順に並べる', () => {
    const ids = ['GK02-0010', 'GK01-0150', 'GK02-0002'].map(QuestionId.parse);
    expect([...ids].sort(QuestionId.compare)).toEqual(['GK01-0150', 'GK02-0002', 'GK02-0010']);
  });
});
