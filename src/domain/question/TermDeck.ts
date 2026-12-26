import { DomainError, ValidationError } from '../shared/errors';
import { shuffle, type Random } from '../shared/Random';
import { easyExplanationFor, type EasyExplanation } from './EasyExplanation';
import type { Question } from './Question';
import { QuestionId } from './QuestionId';
import type { SubjectCode } from './SubjectCode';

/** 用語カードの1枚（design.md 4.9。PR 34）。同じ用語は1枚にまとめる */
export interface TermCard {
  readonly term: string;
  /** 短い説明（同じ用語でも書き方が違えば並べる。同じ文は1つ） */
  readonly meanings: readonly string[];
  /** その用語が出てくる問題（ID の順） */
  readonly questionIds: readonly QuestionId[];
  /** その問題の科目（出てきた順） */
  readonly subjects: readonly SubjectCode[];
}

/** 同じ用語とみなす形（全角・半角、大文字・小文字、空白の違いは無視する） */
const termKey = (term: string) => term.normalize('NFKC').toLowerCase().replace(/\s/gu, '');

/**
 * いまある問題のやさしい解説の用語を、用語ごとにまとめる（問題 ID の順に、初めて出てきた順）。
 * 問題に出さないやさしい解説（問題が無い・正答の記号が違う）の用語は入れない
 */
export function termCards(questions: readonly Question[], explanations: ReadonlyMap<QuestionId, EasyExplanation>): TermCard[] {
  const cards = new Map<string, { term: string; meanings: Set<string>; questionIds: Set<QuestionId>; subjects: Set<SubjectCode> }>();
  for (const question of [...questions].sort((a, b) => QuestionId.compare(a.id, b.id))) {
    for (const { term, meaning } of easyExplanationFor(question, explanations)?.terms ?? []) {
      const key = termKey(term);
      const card = cards.get(key) ?? { term: term.trim(), meanings: new Set(), questionIds: new Set(), subjects: new Set() };
      card.meanings.add(meaning.trim());
      card.questionIds.add(question.id);
      card.subjects.add(question.subject);
      cards.set(key, card);
    }
  }
  return [...cards.values()].map((c) => ({ term: c.term, meanings: [...c.meanings], questionIds: [...c.questionIds], subjects: [...c.subjects] }));
}

/** その科目の問題に出てくる用語（null ならすべて） */
export function termCardsOf(cards: readonly TermCard[], subject: SubjectCode | null): TermCard[] {
  return cards.filter((card) => subject === null || card.subjects.includes(subject));
}

/**
 * めくっていく用語カードの束（不変。design.md 4.9。PR 34）。始めるときに1度だけ並べ替え、roundSize 語ずつの回に分ける。
 * 「まだ」はその回の最後に回し、「覚えた」で外す。どちらも保存しない（記録は回答だけ。design.md 2.1）
 */
export class TermDeck {
  private constructor(
    private readonly queue: readonly TermCard[],
    private readonly rest: readonly TermCard[],
    /** この回の語の数 */
    readonly roundCount: number,
    private readonly roundSize: number,
  ) {}

  /** 用語が無い・1回の語の数が1以上の整数でなければ ValidationError */
  static start(cards: readonly TermCard[], roundSize: number, random: Random): TermDeck {
    if (cards.length === 0) throw new ValidationError('cards', '用語がありません');
    if (!Number.isInteger(roundSize) || roundSize < 1) throw new ValidationError('roundSize', `1回の語の数は1以上の整数です（${roundSize}）`);
    return TermDeck.round(shuffle(cards, random), roundSize);
  }

  private static round(cards: readonly TermCard[], roundSize: number): TermDeck {
    const queue = cards.slice(0, roundSize);
    return new TermDeck(queue, cards.slice(roundSize), queue.length, roundSize);
  }

  /** いまのカード（この回を終えたら null） */
  current(): TermCard | null {
    return this.queue[0] ?? null;
  }

  /** この回で「覚えた」にした数 */
  rememberedCount(): number {
    return this.roundCount - this.queue.length;
  }

  /** 次の回以降に残っている語の数 */
  restCount(): number {
    return this.rest.length;
  }

  /** 覚えた: いまのカードを外す。終わっていれば DomainError */
  remember(): TermDeck {
    this.requireCurrent();
    return new TermDeck(this.queue.slice(1), this.rest, this.roundCount, this.roundSize);
  }

  /** まだ: いまのカードをこの回の最後に回す（最後の1枚なら、もう一度同じカード）。終わっていれば DomainError */
  later(): TermDeck {
    const card = this.requireCurrent();
    return new TermDeck([...this.queue.slice(1), card], this.rest, this.roundCount, this.roundSize);
  }

  /** 次の回へ。この回が残っている・次の語が無ければ DomainError */
  nextRound(): TermDeck {
    if (this.queue.length > 0) throw new DomainError('この回のカードが残っています');
    if (this.rest.length === 0) throw new DomainError('次の用語がありません');
    return TermDeck.round(this.rest, this.roundSize);
  }

  private requireCurrent(): TermCard {
    const card = this.current();
    if (card === null) throw new DomainError('この回のカードは終わっています');
    return card;
  }
}
