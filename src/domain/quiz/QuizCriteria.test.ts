import { describe, expect, it } from 'vitest';
import { ValidationError } from '../shared/errors';
import { categoryIncludes, isSameCategory, minorCategoryCriteria, quickStartCriteria, quizCriteria, repeatedMistakesCriteria, searchCriteria, slowQuestionsCriteria, todayMenuCriteria, type QuizCriteriaParams } from './QuizCriteria';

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

  it('小分類（PR 25）: 小分類まで同じものが同じ分野。小分類の無い分野は大分類のすべてを含む', () => {
    const minor = { subject: 'GK01', major: '架空の大分類A', minor: '架空の小分類A-1' } as const;
    expect(isSameCategory(minor, { ...minor })).toBe(true);
    expect(isSameCategory(minor, { subject: 'GK01', major: '架空の大分類A' })).toBe(false);
    const question = { subject: 'GK01', majorCategory: '架空の大分類A', minorCategory: '架空の小分類A-1' } as const;
    expect(categoryIncludes(minor, question)).toBe(true);
    expect(categoryIncludes(minor, { ...question, minorCategory: '架空の小分類A-2' })).toBe(false);
    expect(categoryIncludes({ subject: 'GK01', major: '架空の大分類A' }, { ...question, minorCategory: '架空の小分類A-2' })).toBe(true);
    expect(quizCriteria({ ...base, categories: [minor, { ...minor }, { subject: 'GK01', major: '架空の大分類A' }] }).categories).toEqual([
      minor,
      { subject: 'GK01', major: '架空の大分類A' },
    ]);
    expect(() => quizCriteria({ ...base, categories: [{ ...minor, minor: ' ' }] })).toThrow(ValidationError);
  });

  it('minorCategoryCriteria（PR 25）: その問題の小分類のすべてを順番どおりに', () => {
    expect(minorCategoryCriteria({ subject: 'GK02', majorCategory: '架空の大分類B', minorCategory: '架空の小分類B-3' })).toEqual({
      subjects: [],
      difficulties: [],
      status: 'all',
      order: 'sequential',
      limit: null,
      categories: [{ subject: 'GK02', major: '架空の大分類B', minor: '架空の小分類B-3' }],
      source: 'all',
    });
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
  const recommended = quizCriteria({
    subjects: [],
    difficulties: [],
    status: 'all',
    order: 'shuffled',
    limit: 10,
    categories: [{ subject: 'GK02', major: '架空の大分類A' }],
  });

  it('未回答があれば全科目の未回答から順番どおり（復習の日・提案があっても）', () => {
    expect(quickStartCriteria({ unanswered: 5, due: 3 }, recommended, 10)).toEqual({
      subjects: [],
      difficulties: [],
      status: 'unanswered',
      order: 'sequential',
      limit: 10,
      categories: [],
      source: 'all',
    });
  });

  it('未回答が無ければ、復習の日が来た問題 → 学習診断の提案 → 全科目からシャッフル の順', () => {
    expect(quickStartCriteria({ unanswered: 0, due: 3 }, recommended, 10)).toMatchObject({ status: 'due', order: 'sequential', limit: 10, categories: [] });
    expect(quickStartCriteria({ unanswered: 0, due: 0 }, recommended, 10)).toBe(recommended);
    expect(quickStartCriteria({ unanswered: 0, due: 0 }, null, 10)).toEqual({
      subjects: [],
      difficulties: [],
      status: 'all',
      order: 'shuffled',
      limit: 10,
      categories: [],
      source: 'all',
    });
  });
});

describe('slowQuestionsCriteria', () => {
  it('全科目の時間がかかった問題を、すべて順番どおりに', () => {
    expect(slowQuestionsCriteria()).toEqual({ subjects: [], difficulties: [], status: 'slow', order: 'sequential', limit: null, categories: [], source: 'all' });
  });
});

describe('repeatedMistakesCriteria', () => {
  it('全科目の同じ誤りを繰り返した問題を、すべて順番どおりに', () => {
    expect(repeatedMistakesCriteria()).toEqual({ subjects: [], difficulties: [], status: 'repeated', order: 'sequential', limit: null, categories: [], source: 'all' });
  });
});

describe('searchCriteria', () => {
  it('検索で当たった問題の演習（PR 24）: 全科目・順番どおり・出した数。探した語は持たない', () => {
    expect(searchCriteria(7)).toEqual({ subjects: [], difficulties: [], status: 'search', order: 'sequential', limit: 7, categories: [], source: 'all' });
  });
});

describe('todayMenuCriteria', () => {
  it('全科目の今日のメニューを、復習と新しい問題の合計の数だけ順番どおりに', () => {
    expect(todayMenuCriteria({ review: 3, fresh: 12 })).toEqual({
      subjects: [],
      difficulties: [],
      status: 'today',
      order: 'sequential',
      limit: 15,
      categories: [],
      source: 'all',
    });
  });
});
