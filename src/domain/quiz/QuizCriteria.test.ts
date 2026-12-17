import { describe, expect, it } from 'vitest';
import { ValidationError } from '../shared/errors';
import { isSameCategory, quickStartCriteria, quizCriteria, type QuizCriteriaParams } from './QuizCriteria';

const base: QuizCriteriaParams = { subjects: [], difficulties: [], status: 'all', order: 'sequential', limit: null };

describe('quizCriteria', () => {
  it('科目・難易度は重複を除いて決まった順に並べる', () => {
    const criteria = quizCriteria({ ...base, subjects: ['GK03', 'GK01', 'GK03'], difficulties: ['advanced', 'basic'] });
    expect(criteria.subjects).toEqual(['GK01', 'GK03']);
    expect(criteria.difficulties).toEqual(['basic', 'advanced']);
    expect(Object.isFrozen(criteria)).toBe(true);
  });

  it('分野は省けば空。重複を除き、科目の順に並べる（同じ科目の中は渡した順）', () => {
    expect(quizCriteria(base).categories).toEqual([]);
    const criteria = quizCriteria({
      ...base,
      categories: [
        { subject: 'GK03', major: '架空の大分類B' },
        { subject: 'GK01', major: '架空の大分類C' },
        { subject: 'GK03', major: '架空の大分類A' },
        { subject: 'GK03', major: '架空の大分類B' },
      ],
    });
    expect(criteria.categories).toEqual([
      { subject: 'GK01', major: '架空の大分類C' },
      { subject: 'GK03', major: '架空の大分類B' },
      { subject: 'GK03', major: '架空の大分類A' },
    ]);
    expect(Object.isFrozen(criteria.categories)).toBe(true);
    expect(Object.isFrozen(criteria.categories[0])).toBe(true);
  });

  it('出どころは省けばすべて。教材だけ・追加だけも選べる（PR 17）', () => {
    expect(quizCriteria(base).source).toBe('all');
    expect(quizCriteria({ ...base, source: 'added' }).source).toBe('added');
    expect(quizCriteria({ ...base, source: 'textbook' }).source).toBe('textbook');
  });

  it('同じ分野は科目と大分類の両方が同じもの', () => {
    expect(isSameCategory({ subject: 'GK01', major: '架空の大分類A' }, { subject: 'GK01', major: '架空の大分類A' })).toBe(true);
    expect(isSameCategory({ subject: 'GK01', major: '架空の大分類A' }, { subject: 'GK02', major: '架空の大分類A' })).toBe(false);
    expect(isSameCategory({ subject: 'GK01', major: '架空の大分類A' }, { subject: 'GK01', major: '架空の大分類B' })).toBe(false);
  });

  it.each([
    ['科目', { subjects: ['GK07'] }],
    ['難易度', { difficulties: ['hard'] }],
    ['対象', { status: 'later' }],
    ['順番', { order: 'random' }],
    ['問題数 0', { limit: 0 }],
    ['問題数 小数', { limit: 2.5 }],
    ['分野の科目', { categories: [{ subject: 'GK07', major: '架空の大分類A' }] }],
    ['分野の大分類が空', { categories: [{ subject: 'GK01', major: ' ' }] }],
    ['出どころ', { source: 'web' }],
  ])('%s が違えば ValidationError', (_, change) => {
    expect(() => quizCriteria({ ...base, ...(change as Partial<QuizCriteriaParams>) })).toThrow(ValidationError);
  });
});

describe('quickStartCriteria', () => {
  it('未回答があれば全科目の未回答から順番どおり、無ければ全科目からシャッフル', () => {
    expect(quickStartCriteria(5, 10)).toEqual({ subjects: [], difficulties: [], status: 'unanswered', order: 'sequential', limit: 10, categories: [], source: 'all' });
    expect(quickStartCriteria(0, 10)).toEqual({ subjects: [], difficulties: [], status: 'all', order: 'shuffled', limit: 10, categories: [], source: 'all' });
  });
});
