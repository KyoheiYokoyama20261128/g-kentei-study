import { describe, expect, it } from 'vitest';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { SeededRandom } from '../../testing/SeededRandom';
import { DomainError, ValidationError } from '../shared/errors';
import { EasyExplanation, type EasyTerm } from './EasyExplanation';
import type { Question } from './Question';
import { TermDeck, termCards, termCardsOf, type TermCard } from './TermDeck';

const gk01 = fictionalQuestionModel('GK01', 1);
const gk01b = fictionalQuestionModel('GK01', 2);
const gk02 = fictionalQuestionModel('GK02', 1);

const easy = (question: Question, terms: EasyTerm[], correctKey = question.correctKey) =>
  EasyExplanation.create({
    questionId: question.id,
    correctKey,
    body: '架空のやさしい解説',
    point: null,
    terms,
    fileId: '3f9b2c1d-6a4e-4b7f-8c2d-1e5a9b0c7d43',
    importedAt: new Date('2026-12-20T03:00:00Z'),
  });
const mapOf = (...list: EasyExplanation[]) => new Map(list.map((e) => [e.questionId, e]));

describe('termCards', () => {
  it('同じ用語（全角・半角、大文字・小文字、空白の違いは無視）を1枚にまとめ、問題 ID の順に並べる', () => {
    const cards = termCards(
      [gk02, gk01b, gk01],
      mapOf(
        easy(gk02, [{ term: 'ＭＩＫＡＮ 法', meaning: '架空の説明2' }]),
        easy(gk01, [{ term: 'Mikan法', meaning: '架空の説明1' }, { term: 'りんご法', meaning: '架空の説明3' }]),
        easy(gk01b, [{ term: 'mikan法', meaning: '架空の説明1' }]),
      ),
    );
    expect(cards).toEqual([
      { term: 'Mikan法', meanings: ['架空の説明1', '架空の説明2'], questionIds: ['GK01-0001', 'GK01-0002', 'GK02-0001'], subjects: ['GK01', 'GK02'] },
      { term: 'りんご法', meanings: ['架空の説明3'], questionIds: ['GK01-0001'], subjects: ['GK01'] },
    ]);
    expect(termCardsOf(cards, 'GK02').map((c) => c.term)).toEqual(['Mikan法']);
    expect(termCardsOf(cards, null)).toHaveLength(2);
    expect(termCardsOf(cards, 'GK05')).toEqual([]);
  });

  it('問題が無い・正答の記号が違うやさしい解説の用語は入れない', () => {
    const wrongKey = gk01.correctKey === 'a' ? 'b' : 'a';
    const terms = [{ term: '架空の用語', meaning: '架空の説明' }];
    expect(termCards([gk01], mapOf(easy(gk01, terms, wrongKey), easy(gk02, terms)))).toEqual([]);
  });
});

describe('TermDeck', () => {
  const cards = (count: number) =>
    Array.from({ length: count }, (_, i): TermCard => ({ term: `架空の用語${i + 1}`, meanings: ['架空の説明'], questionIds: [gk01.id], subjects: ['GK01'] }));

  it('「覚えた」で外れ、「まだ」はその回の最後に回る。すべて覚えたら終わり', () => {
    const start = TermDeck.start(cards(3), 20, new SeededRandom(1));
    const first = start.current()!;
    const afterLater = start.later();
    expect(start.current()).toBe(first); // 元の束は変わらない
    expect(afterLater.current()).not.toBe(first);
    const last = afterLater.remember().remember();
    expect(last.current()).toBe(first);
    expect([last.rememberedCount(), last.roundCount]).toEqual([2, 3]);
    expect(last.later().current()).toBe(first); // 最後の1枚はもう一度同じカード
    const done = last.remember();
    expect(done.current()).toBeNull();
    expect(done.rememberedCount()).toBe(3);
    expect(() => done.remember()).toThrow(DomainError);
    expect(() => done.later()).toThrow(DomainError);
    expect(() => done.nextRound()).toThrow(DomainError);
  });

  it('多ければ回に分け、どの用語も1回ずつ出る', () => {
    let deck = TermDeck.start(cards(5), 2, new SeededRandom(2));
    const seen: string[] = [];
    const rounds: number[] = [];
    expect(() => deck.nextRound()).toThrow(DomainError);
    for (;;) {
      rounds.push(deck.roundCount);
      for (let card = deck.current(); card !== null; card = deck.current()) {
        seen.push(card.term);
        deck = deck.remember();
      }
      if (deck.restCount() === 0) break;
      deck = deck.nextRound();
    }
    expect(rounds).toEqual([2, 2, 1]);
    expect(seen.sort()).toEqual(cards(5).map((c) => c.term));
  });

  it('用語が無い・1回の語の数が不正なら ValidationError', () => {
    expect(() => TermDeck.start([], 20, new SeededRandom())).toThrow(ValidationError);
    expect(() => TermDeck.start(cards(1), 0, new SeededRandom())).toThrow(ValidationError);
  });
});
