import { describe, expect, it } from 'vitest';
import { ValidationError } from '../shared/errors';
import { quickStartCriteria, quizCriteria, type QuizCriteria } from './QuizCriteria';

const base: QuizCriteria = { subjects: [], difficulties: [], status: 'all', order: 'sequential', limit: null };

describe('quizCriteria', () => {
  it('科目・難易度は重複を除いて決まった順に並べる', () => {
    const criteria = quizCriteria({ ...base, subjects: ['GK03', 'GK01', 'GK03'], difficulties: ['advanced', 'basic'] });
    expect(criteria.subjects).toEqual(['GK01', 'GK03']);
    expect(criteria.difficulties).toEqual(['basic', 'advanced']);
    expect(Object.isFrozen(criteria)).toBe(true);
  });

  it.each([
    ['科目', { subjects: ['GK07'] }],
    ['難易度', { difficulties: ['hard'] }],
    ['対象', { status: 'mistakes' }],
    ['順番', { order: 'random' }],
    ['問題数 0', { limit: 0 }],
    ['問題数 小数', { limit: 2.5 }],
  ])('%s が違えば ValidationError', (_, change) => {
    expect(() => quizCriteria({ ...base, ...(change as Partial<QuizCriteria>) })).toThrow(ValidationError);
  });
});

describe('quickStartCriteria', () => {
  it('未回答があれば全科目の未回答から順番どおり、無ければ全科目からシャッフル', () => {
    expect(quickStartCriteria(5, 10)).toEqual({ subjects: [], difficulties: [], status: 'unanswered', order: 'sequential', limit: 10 });
    expect(quickStartCriteria(0, 10)).toEqual({ subjects: [], difficulties: [], status: 'all', order: 'shuffled', limit: 10 });
  });
});
