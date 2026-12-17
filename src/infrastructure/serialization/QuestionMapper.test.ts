import { describe, expect, it } from 'vitest';
import { Textbook } from '../../domain/question/Textbook';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { CorruptDataError } from './errors';
import { questionFromRecord, questionToRecord, textbookFromRecord, textbookToRecord } from './QuestionMapper';

const importedAt = new Date('2026-12-17T03:00:00.000Z');

describe('questionToRecord / questionFromRecord', () => {
  it('保存して読むと同じ問題に戻る（設計どおりの欄・日時は UTC の ISO 8601）', () => {
    const question = fictionalQuestionModel('GK02', 3);
    const record = questionToRecord(question, importedAt);
    expect(Object.keys(record).sort()).toEqual(
      ['choices', 'correctKey', 'difficulty', 'id', 'importedAt', 'majorCategory', 'minorCategory', 'number', 'overallExplanation', 'reference', 'source', 'stem', 'subject', 'syllabusNote'].sort(),
    );
    expect(record).toMatchObject({ id: 'GK02-0003', subject: 'GK02', number: 3, source: 'textbook', reference: null, importedAt: '2026-12-17T03:00:00.000Z' });
    expect(questionFromRecord(structuredClone(record)).toSnapshot()).toEqual(question.toSnapshot());
  });

  it('壊れたレコードは CorruptDataError。文言は項目の名前だけで、中身（教材の文）を入れない', () => {
    const record = { ...questionToRecord(fictionalQuestionModel('GK02', 3), importedAt) } as Record<string, unknown>;
    const broken: Record<string, unknown>[] = [
      { ...record, stem: 42 },
      { ...record, stem: '  ' },
      { ...record, choices: (record.choices as unknown[]).slice(0, 3) },
      { ...record, choices: 'x' },
      { ...record, id: 'GK02-0004' },
      { ...record, difficulty: 'unknown' },
      { ...record, importedAt: 'yesterday' },
      { ...record, syllabusNote: undefined },
    ];
    for (const raw of broken) {
      const error = (() => {
        try {
          questionFromRecord(raw);
        } catch (e) {
          return e;
        }
        return null;
      })();
      expect(error).toBeInstanceOf(CorruptDataError);
      expect((error as Error).message).not.toMatch(/みかん|架空/);
    }
    expect(() => questionFromRecord(null)).toThrow(CorruptDataError);
  });
});

describe('textbookToRecord / textbookFromRecord', () => {
  it('保存して読むと同じ冊の情報に戻る', () => {
    const textbook = Textbook.create({ subject: 'GK05', questionCount: 148, importedAt, fileName: 'fictional.pdf', problemCount: 2 });
    const record = textbookToRecord(textbook);
    expect(record).toEqual({ subject: 'GK05', questionCount: 148, problemCount: 2, importedAt: '2026-12-17T03:00:00.000Z', fileName: 'fictional.pdf' });
    expect(textbookFromRecord(structuredClone(record)).toSnapshot()).toEqual(textbook.toSnapshot());
  });

  it('壊れたレコードは CorruptDataError', () => {
    const record = textbookToRecord(Textbook.create({ subject: 'GK05', questionCount: 1, importedAt, fileName: 'f.pdf', problemCount: 0 }));
    for (const raw of [{ ...record, subject: 'GK09' }, { ...record, questionCount: -1 }, { ...record, fileName: null }, 'x']) {
      expect(() => textbookFromRecord(raw)).toThrow(CorruptDataError);
    }
  });
});
