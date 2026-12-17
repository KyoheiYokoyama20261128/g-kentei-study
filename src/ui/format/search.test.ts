import { describe, expect, it } from 'vitest';
import { SEARCH_DISPLAY_LIMIT, SEARCH_QUIZ_LIMIT } from '../../config/search';
import { searchCountText, searchFieldLabel, searchSnippet, searchStartLabel } from './search';

describe('問題の検索の表示の文（PR 24）', () => {
  it('当たった欄の名前（肢は教材の記号）', () => {
    expect(searchFieldLabel({ field: 'stem', key: null })).toBe('問題文');
    expect(searchFieldLabel({ field: 'choice', key: 'b' })).toBe('選択肢イ');
    expect(searchFieldLabel({ field: 'choiceExplanation', key: 'd' })).toBe('エの解説');
    expect(searchFieldLabel({ field: 'overall', key: null })).toBe('総合解説');
    expect(searchFieldLabel({ field: 'category', key: null })).toBe('分類');
    expect(searchFieldLabel({ field: 'id', key: null })).toBe('問題 ID');
  });

  it('前後を抜き出し、切ったところに「…」。改行は空白にする', () => {
    const text = '架空の手法みかん法は、\nデータを一度だけ読む。';
    expect(searchSnippet({ text, start: 5, end: 9 }, 3)).toEqual({ before: '…の手法', hit: 'みかん法', after: 'は、 …' });
    expect(searchSnippet({ text, start: 0, end: 2 }, 100)).toEqual({ before: '', hit: '架空', after: 'の手法みかん法は、 データを一度だけ読む。' });
  });

  it('数とボタン（多いときは先頭だけ）', () => {
    expect(searchCountText(12)).toBe('12問');
    expect(searchCountText(SEARCH_DISPLAY_LIMIT + 1)).toBe(`${SEARCH_DISPLAY_LIMIT + 1}問（先頭の${SEARCH_DISPLAY_LIMIT}問を出します。語を足すと絞り込めます）`);
    expect(searchStartLabel(12)).toBe('12問を解く');
    expect(searchStartLabel(SEARCH_QUIZ_LIMIT + 1)).toBe(`先頭の${SEARCH_QUIZ_LIMIT}問を解く`);
  });
});
