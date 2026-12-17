import { describe, expect, it } from 'vitest';
import { fictionalTextbookPages } from '../../testing/fictionalTextbook';
import { duplicateSubjects, textbookFromReport } from './importPlan';
import { parseTextbook } from './TextbookParser';
import { validateTextbook } from './TextbookValidator';

const reportOf = (options: Parameters<typeof fictionalTextbookPages>[0]) =>
  validateTextbook(parseTextbook(fictionalTextbookPages(options), { fileName: 'fictional.pdf' }), 'GK02');

describe('textbookFromReport', () => {
  it('全問合格なら problemCount 0', () => {
    const importedAt = new Date('2026-12-17T03:00:00Z');
    const textbook = textbookFromReport(reportOf({}), 'fictional.pdf', importedAt);
    expect(textbook.toSnapshot()).toEqual({ subject: 'GK02', questionCount: 150, importedAt, fileName: 'fictional.pdf', problemCount: 0 });
    expect(textbook.isComplete()).toBe(true);
  });

  it('不合格・欠番の問題は保存しなかった数として数える', () => {
    const report = reportOf({ corrupt: { dropStem: [1, 2], omitQuestion: [3] } });
    const textbook = textbookFromReport(report, 'fictional.pdf', new Date('2026-12-17T03:00:00Z'));
    expect(textbook).toMatchObject({ questionCount: 147, problemCount: 3 });
    expect(textbook.isComplete()).toBe(false);
  });
});

describe('TextbookReport.canSave', () => {
  it('保存できる問題が1問以上あれば保存できる', () => {
    expect(reportOf({ count: 1 }).canSave()).toBe(true);
    expect(validateTextbook(parseTextbook([], { fileName: 'GK02.pdf' }), 'GK02').canSave()).toBe(false);
  });
});

describe('duplicateSubjects', () => {
  it('2冊以上ある科目を1回ずつ返す', () => {
    expect(duplicateSubjects(['GK01', 'GK02', 'GK01', 'GK03', 'GK01', 'GK02'])).toEqual(['GK01', 'GK02']);
    expect(duplicateSubjects(['GK01', 'GK02'])).toEqual([]);
  });
});
