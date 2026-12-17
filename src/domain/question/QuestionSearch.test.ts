import { describe, expect, it } from 'vitest';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import type { Question } from './Question';
import { isSearchable, searchQuestions, searchTerms, type SearchHit } from './QuestionSearch';

// 架空の問題だけを使う（src/testing/fictionalTextbook.ts。7の倍数は英語の語が入る・5の倍数は総合解説に箇条書き）
const questions: Question[] = [
  ...Array.from({ length: 15 }, (_, i) => fictionalQuestionModel('GK02', i + 1)),
  ...Array.from({ length: 3 }, (_, i) => fictionalQuestionModel('GK01', i + 31)),
];
const OPTIONS = { minLength: 2 };
const ids = (hits: SearchHit[]) => hits.map((h) => h.question.id);
const matched = (hit: SearchHit) => hit.match.text.slice(hit.match.start, hit.match.end);

describe('searchQuestions', () => {
  it('語は空白で区切って正規化する。合わせて minLength 文字に満たなければ探さない', () => {
    expect(searchTerms('  ＡＢＣ　 みかん ')).toEqual(['abc', 'みかん']);
    expect(isSearchable(' み ', 2)).toBe(false);
    expect(isSearchable('み か', 2)).toBe(true);
    expect(searchQuestions(questions, '', OPTIONS)).toEqual([]);
    expect(searchQuestions(questions, 'み', OPTIONS)).toEqual([]);
  });

  it('当たった問題を ID の順（科目 → 番号）に返し、当たった箇所は問題文を先に選ぶ', () => {
    const hits = searchQuestions(questions, 'みかん法1', OPTIONS);
    expect(ids(hits)).toEqual(['GK02-0001', 'GK02-0010', 'GK02-0011', 'GK02-0012', 'GK02-0013', 'GK02-0014', 'GK02-0015']);
    expect(hits[0]!.match.field).toBe('stem');
    expect(matched(hits[0]!)).toBe('みかん法1');
  });

  it('全角の英字・大文字でも当たり、位置はもとの文に戻す', () => {
    const [hit, ...rest] = searchQuestions(questions, 'ＧＲＡＤＩＥＮＴ　Descent', OPTIONS);
    expect(rest.map((h) => h.question.id)).toEqual(['GK02-0014']);
    expect(hit!.question.id).toBe('GK02-0007');
    expect(hit!.match).toMatchObject({ field: 'stem', key: null });
    expect(matched(hit!)).toBe('gradient');
  });

  it('すべての語を含む問題だけ（語ごとに別の欄でもよい）', () => {
    expect(ids(searchQuestions(questions, 'みかん法3 架空の大分類B', OPTIONS))).toEqual(['GK01-0031', 'GK01-0032', 'GK01-0033']);
    expect(ids(searchQuestions(questions, 'みかん法3 架空の大分類A', OPTIONS))).toEqual(['GK02-0003']);
  });

  it('選択肢・肢ごとの解説・総合解説・分類・問題 ID でも当たり、その欄と肢を返す', () => {
    const choice = searchQuestions(questions, '何度も出し直す手法', OPTIONS)[0]!;
    expect(choice.match.field).toBe('choice');
    expect(choice.match.key).not.toBeNull();
    const explanation = searchQuestions(questions, '出し直すことはない', OPTIONS)[0]!;
    expect(explanation.match.field).toBe('choiceExplanation');
    expect(searchQuestions(questions, '果物の名前', OPTIONS)[0]!.match.field).toBe('overall');
    expect(searchQuestions(questions, '小分類B-2', OPTIONS)[0]!.match.field).toBe('category');
    const id = searchQuestions(questions, 'gk02-0003', OPTIONS);
    expect(ids(id)).toEqual(['GK02-0003']);
    expect(id[0]!.match.field).toBe('id');
    expect(matched(id[0]!)).toBe('GK02-0003');
  });

  it('改行をまたいでも当たる（空白・改行は無視する）', () => {
    const hits = searchQuestions(questions, '読む。・架空の要点その2', OPTIONS);
    expect(ids(hits)).toEqual(['GK02-0005', 'GK02-0010', 'GK02-0015']);
    expect(hits[0]!.match.field).toBe('overall');
    expect(matched(hits[0]!)).toBe('読む。\n・架空の要点その2');
  });
});
