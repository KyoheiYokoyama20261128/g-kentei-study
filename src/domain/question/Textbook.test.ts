import { describe, expect, it } from 'vitest';
import { ValidationError } from '../shared/errors';
import { Textbook } from './Textbook';

const base = {
  subject: 'GK02' as const,
  questionCount: 148,
  importedAt: new Date('2026-12-17T03:00:00Z'),
  fileName: 'fictional-GK02.pdf',
  problemCount: 2,
};

describe('Textbook', () => {
  it('取り込んだ1冊の情報を持ち、不合格が0なら全問合格', () => {
    expect(Textbook.create(base).isComplete()).toBe(false);
    expect(Textbook.create({ ...base, questionCount: 150, problemCount: 0 }).isComplete()).toBe(true);
  });

  it('渡した日時を後から変えても影響しない', () => {
    const importedAt = new Date('2026-12-17T03:00:00Z');
    const textbook = Textbook.create({ ...base, importedAt });
    importedAt.setFullYear(2000);
    expect(textbook.importedAt.toISOString()).toBe('2026-12-17T03:00:00.000Z');
  });

  it('数が負・小数、日時が不正なら ValidationError', () => {
    expect(() => Textbook.create({ ...base, questionCount: -1 })).toThrow(ValidationError);
    expect(() => Textbook.create({ ...base, problemCount: 0.5 })).toThrow(ValidationError);
    expect(() => Textbook.create({ ...base, importedAt: new Date('invalid') })).toThrow(ValidationError);
    expect(() => Textbook.create({ ...base, subject: 'GK09' as never })).toThrow(ValidationError);
  });
});
