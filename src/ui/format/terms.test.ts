import { describe, expect, it } from 'vitest';
import { QuestionId } from '../../domain/question/QuestionId';
import { TermDeck, type TermCard } from '../../domain/question/TermDeck';
import { SeededRandom } from '../../testing/SeededRandom';
import { termProgressText, termSourceText, termSubjectOptions } from './terms';

const card = (term: string, subjects: TermCard['subjects'], count = 1): TermCard => ({
  term,
  meanings: ['架空の説明'],
  questionIds: Array.from({ length: count }, (_, i) => QuestionId.parse(`GK01-000${i + 1}`)),
  subjects,
});

describe('用語カードの文言', () => {
  it('範囲の選択肢は用語のある科目だけ', () => {
    expect(termSubjectOptions([card('架空1', ['GK01', 'GK03']), card('架空2', ['GK01'])]).map((o) => [o.value, o.label])).toEqual([
      ['', 'すべて（2語）'],
      ['GK01', 'GK01 基礎・歴史（2語）'],
      ['GK03', 'GK03 DL基礎（1語）'],
    ]);
  });

  it('進み具合と、出てきた問題（3問まで並べる）', () => {
    expect(termProgressText(TermDeck.start([card('架空1', ['GK01']), card('架空2', ['GK01'])], 20, new SeededRandom()).remember())).toBe('覚えた 1 / 2語');
    expect(termSourceText(card('架空', ['GK01'], 1))).toBe('GK01-0001 の解説より');
    expect(termSourceText(card('架空', ['GK01'], 5))).toBe('GK01-0001・GK01-0002・GK01-0003 ほか2問の解説より');
  });
});
