import { describe, expect, it } from 'vitest';
import { quizCriteria } from '../../domain/quiz/QuizCriteria';
import { initialSetup, toggled } from './quizSetup';

const last = quizCriteria({ subjects: ['GK02', 'GK04'], difficulties: ['basic'], status: 'unanswered', order: 'shuffled', limit: 20 });

describe('出題条件の初期値', () => {
  it('前回の条件が無ければ、全科目・すべて・順番どおり・10問', () => {
    expect(initialSetup(null, null, ['GK01', 'GK02'])).toEqual({ subjects: [], difficulties: [], status: 'all', order: 'sequential', limit: 10, categories: [], source: 'all' });
  });

  it('前回選んだ条件を使う（取り込んでいない科目は外す）', () => {
    expect(initialSetup(last, null, ['GK02', 'GK04'])).toEqual(last);
    expect(initialSetup(last, null, ['GK02']).subjects).toEqual(['GK02']);
    expect(initialSetup(last, null, ['GK01']).subjects).toEqual([]); // 外して空になれば全科目
  });

  it('科目のカードから来たら、科目だけその科目にする（取り込んでいない科目・違う値なら使わない）', () => {
    expect(initialSetup(last, 'GK04', ['GK02', 'GK04'])).toEqual({ ...last, subjects: ['GK04'] });
    expect(initialSetup(null, 'GK03', ['GK01']).subjects).toEqual([]);
    expect(initialSetup(last, 'GK99', ['GK02']).subjects).toEqual(['GK02']);
  });

  it('分野（学習診断から始めるときだけ使う）は持ち込まない', () => {
    const withCategory = quizCriteria({ ...last, categories: [{ subject: 'GK02', major: '架空の大分類A' }] });
    expect(initialSetup(withCategory, null, ['GK02', 'GK04']).categories).toEqual([]);
  });

  it('問題数が選択肢に無ければ既定の数（すべては選択肢にある）', () => {
    expect(initialSetup({ ...last, limit: 15 }, null, ['GK02']).limit).toBe(10);
    expect(initialSetup({ ...last, limit: null }, null, ['GK02']).limit).toBeNull();
  });
});

describe('チップの選び直し', () => {
  it('選んでいれば外し、選んでいなければ足す', () => {
    expect(toggled(['basic'], 'advanced')).toEqual(['basic', 'advanced']);
    expect(toggled(['basic', 'advanced'], 'basic')).toEqual(['advanced']);
  });
});
