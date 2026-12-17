import { describe, expect, it } from 'vitest';
import { ValidationError } from '../shared/errors';
import type { ChoiceKey } from './ChoiceKey';
import { ChoiceOrder } from './ChoiceOrder';
import { Question, type QuestionParams } from './Question';

// 架空の問題（教材の文は使わない）
function params(overrides: Partial<QuestionParams> = {}): QuestionParams {
  return {
    subject: 'GK02',
    number: 3,
    majorCategory: '架空の大分類',
    minorCategory: '架空の小分類',
    difficulty: 'standard',
    stem: '架空のアルゴリズム「みかん法」の説明として、最も適切なものを1つ選べ。',
    choices: (['a', 'b', 'c', 'd'] as ChoiceKey[]).map((key) => ({
      key,
      text: `架空の選択肢 ${key}`,
      explanation: `架空の肢の解説 ${key}`,
    })),
    correctKey: 'c',
    overallExplanation: '架空の総合解説',
    syllabusNote: '架空のシラバス 2026年版',
    reference: null,
    source: 'textbook',
    ...overrides,
  };
}

describe('Question.create', () => {
  it('ID は科目と番号から作る', () => {
    const q = Question.create(params());
    expect(q.id).toBe('GK02-0003');
    expect(q.isCorrect('c')).toBe(true);
    expect(q.isCorrect('a')).toBe(false);
    expect(q.choice('b').text).toBe('架空の選択肢 b');
  });

  it('渡した ID が科目・番号と合わなければ ValidationError', () => {
    expect(() => Question.create(params({ id: 'GK02-0004' }))).toThrow(ValidationError);
    expect(Question.create(params({ id: 'GK02-0003' })).id).toBe('GK02-0003');
  });

  it('選択肢は a〜d の順に4つ', () => {
    const p = params();
    expect(() => Question.create({ ...p, choices: p.choices.slice(0, 3) })).toThrow(ValidationError);
    expect(() => Question.create({ ...p, choices: [p.choices[1]!, p.choices[0]!, p.choices[2]!, p.choices[3]!] })).toThrow(
      ValidationError,
    );
  });

  it('問題文・選択肢・肢の解説・総合解説・分類が空なら ValidationError（項目の名前だけを出す）', () => {
    const p = params();
    const cases: Partial<QuestionParams>[] = [
      { stem: ' ' },
      { overallExplanation: '' },
      { majorCategory: '' },
      { minorCategory: '　' },
      { choices: p.choices.map((c) => (c.key === 'b' ? { ...c, text: '' } : c)) },
      { choices: p.choices.map((c) => (c.key === 'd' ? { ...c, explanation: '' } : c)) },
    ];
    for (const overrides of cases) {
      let error: unknown;
      try {
        Question.create(params(overrides));
      } catch (e) {
        error = e;
      }
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as Error).message).not.toContain('架空');
    }
  });

  it('対象（シラバス）ともとにした箇所は無くてもよい', () => {
    const q = Question.create(params({ syllabusNote: null, reference: null }));
    expect(q.syllabusNote).toBeNull();
    expect(() => Question.create(params({ syllabusNote: '' }))).toThrow(ValidationError);
  });

  it('正答・難易度・出どころが決まった値でなければ ValidationError', () => {
    expect(() => Question.create(params({ correctKey: 'e' as ChoiceKey }))).toThrow(ValidationError);
    expect(() => Question.create(params({ difficulty: 'hard' as never }))).toThrow(ValidationError);
    expect(() => Question.create(params({ source: 'web' as never }))).toThrow(ValidationError);
  });

  it('作った後に中身を変えられない', () => {
    const q = Question.create(params());
    expect(Object.isFrozen(q.choices)).toBe(true);
    expect(Object.isFrozen(q.choices[0])).toBe(true);
  });

  it('toSnapshot から作り直すと同じ内容になる', () => {
    const q = Question.create(params());
    const again = Question.create(q.toSnapshot());
    expect(again.toSnapshot()).toEqual(q.toSnapshot());
  });

  describe('追加した問題（design.md 4.8）', () => {
    const added = (overrides: Partial<QuestionParams> = {}) =>
      params({ id: 'T1-0003', source: 'added', reference: '架空の教科書 第2章（p.45）', syllabusNote: null, ...overrides });

    it('渡した T1-0003 の形の ID を使い、科目は ID と別に持つ', () => {
      const q = Question.create(added({ subject: 'GK05' }));
      expect(q.id).toBe('T1-0003');
      expect(q.subject).toBe('GK05');
      expect(q.source).toBe('added');
      expect(q.reference).toBe('架空の教科書 第2章（p.45）');
      expect(Question.create(q.toSnapshot()).toSnapshot()).toEqual(q.toSnapshot());
    });

    it('ID が無い・教材の問題の形・番号と合わないなら ValidationError', () => {
      const fieldOf = (overrides: Partial<QuestionParams>) => {
        try {
          Question.create(added(overrides));
        } catch (e) {
          return (e as ValidationError).field;
        }
        return null;
      };
      expect(fieldOf({ id: undefined })).toBe('id');
      expect(fieldOf({ id: 'GK02-0003' })).toBe('id');
      expect(fieldOf({ id: 'T1-3' })).toBe('id');
      expect(fieldOf({ number: 4 })).toBe('number');
    });

    it('もとにした箇所が要る（教材の PDF の問題は無くてよい）', () => {
      expect(() => Question.create(added({ reference: null }))).toThrow(ValidationError);
      expect(() => Question.create(added({ reference: ' ' }))).toThrow(ValidationError);
      expect(Question.create(params({ reference: null })).reference).toBeNull();
    });

    it('教材の PDF の問題に T1 の形の ID は使えない', () => {
      expect(() => Question.create(params({ id: 'T1-0003' }))).toThrow(ValidationError);
    });
  });
});

describe('Question.explanationsInReadingOrder（採点の後の解説の順。design.md 8.2 Q5）', () => {
  const q = Question.create(params({ correctKey: 'c' }));
  const summary = (blocks: ReturnType<Question['explanationsInReadingOrder']>) =>
    blocks.map((b) => (b.kind === 'overall' ? 'overall' : `${b.key}:${b.role}`));

  it('不正解: 選んだ肢 → 正解の肢 → 総合解説 → 残りの肢（表示の順）', () => {
    expect(summary(q.explanationsInReadingOrder('a', ChoiceOrder.identity()))).toEqual([
      'a:chosen',
      'c:correct',
      'overall',
      'b:other',
      'd:other',
    ]);
    expect(summary(q.explanationsInReadingOrder('a', ChoiceOrder.parse('dcba')))).toEqual([
      'a:chosen',
      'c:correct',
      'overall',
      'd:other',
      'b:other',
    ]);
  });

  it('正解: 選んだ肢（＝正解の肢）を1回だけ', () => {
    expect(summary(q.explanationsInReadingOrder('c', ChoiceOrder.parse('bcda')))).toEqual(['c:chosen-correct', 'overall', 'b:other', 'd:other', 'a:other']);
  });

  it('肢の解説と総合解説の文をそのまま持つ', () => {
    const [chosen, correct, overall] = q.explanationsInReadingOrder('b', ChoiceOrder.identity());
    expect(chosen).toEqual({ kind: 'choice', key: 'b', role: 'chosen', text: '架空の肢の解説 b' });
    expect(correct).toMatchObject({ key: 'c', text: '架空の肢の解説 c' });
    expect(overall).toEqual({ kind: 'overall', text: '架空の総合解説' });
  });
});
