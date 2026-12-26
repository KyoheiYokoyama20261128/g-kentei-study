import { describe, expect, it } from 'vitest';
import { answerTo } from '../../testing/answers';
import { fictionalAddedQuestionModel } from '../../testing/fictionalPack';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { SeededRandom } from '../../testing/SeededRandom';
import { Bookmark } from '../learning/Bookmark';
import { LearningRecords } from '../learning/LearningRecords';
import { IntervalReviewPolicy, type ReviewContext } from '../learning/ReviewPolicy';
import { LocalDate } from '../shared/LocalDate';
import type { Question } from '../question/Question';
import { QuestionId } from '../question/QuestionId';
import { countMatching, selectQuestions } from './QuestionSelector';
import { minorCategoryCriteria, quizCriteria, shortQuizCriteria, type QuizCriteriaParams } from './QuizCriteria';

// 架空の問題: GK01 と GK02 を 10問ずつ（難易度は番号で決まる: 1〜3 基礎・4〜8 標準・9〜10 応用）
const questions: Question[] = (['GK02', 'GK01'] as const).flatMap((subject) =>
  Array.from({ length: 10 }, (_, i) => fictionalQuestionModel(subject, 10 - i)),
);
const criteria = (change: Partial<QuizCriteriaParams> = {}) =>
  quizCriteria({ subjects: [], difficulties: [], status: 'all', order: 'sequential', limit: null, ...change });
const none = LearningRecords.from([]);
// 復習の日: 間違えた翌日・3日後…（今日は 2026-12-05）
const REVIEW: ReviewContext = { policy: new IntervalReviewPolicy([1, 3, 7, 14, 30]), today: LocalDate.of(2026, 12, 5) };
const numbersOf = (ids: readonly string[]) => ids.join(' ');

describe('selectQuestions', () => {
  it('順番どおり: 科目 → 番号の順で、先頭から問題数だけ', () => {
    const ids = selectQuestions(questions, none, criteria({ limit: 3 }), new SeededRandom(), REVIEW);
    expect(numbersOf(ids)).toBe('GK01-0001 GK01-0002 GK01-0003');
  });

  it('科目・難易度で絞る', () => {
    const ids = selectQuestions(questions, none, criteria({ subjects: ['GK02'], difficulties: ['advanced'] }), new SeededRandom(), REVIEW);
    expect(numbersOf(ids)).toBe('GK02-0009 GK02-0010');
  });

  it('分野（科目と大分類）で絞る。同じ名前の大分類でも科目が違えば入らない', () => {
    // 架空の教材は 1〜30 が大分類A、31〜60 が大分類B。GK01 に31〜33、GK02 に31を足して確かめる
    const withB = [...questions, ...[31, 32, 33].map((n) => fictionalQuestionModel('GK01', n)), fictionalQuestionModel('GK02', 31)];
    const inA = criteria({ categories: [{ subject: 'GK02', major: '架空の大分類A' }], difficulties: ['basic'] });
    expect(numbersOf(selectQuestions(withB, none, inA, new SeededRandom(), REVIEW))).toBe('GK02-0001 GK02-0002 GK02-0003');
    const inB = criteria({ categories: [{ subject: 'GK01', major: '架空の大分類B' }] });
    expect(numbersOf(selectQuestions(withB, none, inB, new SeededRandom(), REVIEW))).toBe('GK01-0031 GK01-0032 GK01-0033');
    expect(countMatching(withB, none, inB, REVIEW)).toBe(3);
  });

  it('小分類（PR 25）: その問題と同じ小分類の問題だけを番号の順に（架空の教材は 1 と 19 が同じ小分類 A-1）', () => {
    const more = [...questions, fictionalQuestionModel('GK01', 19), fictionalQuestionModel('GK02', 19), fictionalQuestionModel('GK01', 20)];
    const sameAsFirst = minorCategoryCriteria(fictionalQuestionModel('GK01', 1));
    expect(numbersOf(selectQuestions(more, none, sameAsFirst, new SeededRandom(), REVIEW))).toBe('GK01-0001 GK01-0019');
    expect(countMatching(more, none, sameAsFirst, REVIEW)).toBe(2);
  });

  it('出どころ（教材・追加）で絞る。追加した問題は教材の問題の後に、記号 → 番号の順', () => {
    const withAdded = [fictionalAddedQuestionModel('T2', 1, 'GK02'), ...questions, fictionalAddedQuestionModel('T1', 2, 'GK01'), fictionalAddedQuestionModel('T1', 1, 'GK02')];
    expect(numbersOf(selectQuestions(withAdded, none, criteria({ source: 'added' }), new SeededRandom(), REVIEW))).toBe('T1-0001 T1-0002 T2-0001');
    expect(numbersOf(selectQuestions(withAdded, none, criteria({ source: 'added', subjects: ['GK02'] }), new SeededRandom(), REVIEW))).toBe('T1-0001 T2-0001');
    expect(countMatching(withAdded, none, criteria({ source: 'textbook' }), REVIEW)).toBe(20);
    expect(countMatching(withAdded, none, criteria(), REVIEW)).toBe(23);
    expect(selectQuestions(withAdded, none, criteria(), new SeededRandom(), REVIEW).slice(-3)).toEqual(['T1-0001', 'T1-0002', 'T2-0001']);
  });

  it('時間がかかった問題: 最新の回答が正解で60秒より長い問題だけ（PR 21）', () => {
    const q = (id: string) => questions.find((x) => x.id === id)!;
    const records = LearningRecords.from([
      answerTo(q('GK02-0003'), { at: '2026-12-01T00:00:00Z', correct: true, elapsedMs: 75_000 }),
      answerTo(q('GK01-0005'), { at: '2026-12-01T00:00:00Z', correct: true, elapsedMs: 61_000 }),
      answerTo(q('GK01-0006'), { at: '2026-12-01T00:00:00Z', correct: false, elapsedMs: 90_000 }),
      answerTo(q('GK01-0007'), { at: '2026-12-01T00:00:00Z', correct: true, elapsedMs: 20_000 }),
    ]);
    expect(numbersOf(selectQuestions(questions, records, criteria({ status: 'slow' }), new SeededRandom(), REVIEW))).toBe('GK01-0005 GK02-0003');
    expect(countMatching(questions, records, criteria({ status: 'slow', subjects: ['GK02'] }), REVIEW)).toBe(1);
  });

  it('同じ誤りを繰り返した問題: 間違いノートにあり、同じ誤りの肢を2回以上選んだ問題だけ（PR 22）', () => {
    const q = (id: string) => questions.find((x) => x.id === id)!;
    const wrong = (id: string) => (['a', 'b', 'c', 'd'] as const).find((k) => k !== q(id).correctKey)!;
    const twice = (id: string, day: number) => [1, 2].map((n) => answerTo(q(id), { at: `2026-12-0${day}T0${n}:00:00Z`, chosenKey: wrong(id) }));
    const records = LearningRecords.from([
      ...twice('GK02-0004', 1),
      ...twice('GK01-0008', 1),
      answerTo(q('GK01-0002'), { at: '2026-12-01T00:00:00Z', chosenKey: wrong('GK01-0002') }),
    ]);
    expect(numbersOf(selectQuestions(questions, records, criteria({ status: 'repeated' }), new SeededRandom(), REVIEW))).toBe('GK01-0008 GK02-0004');
  });

  it('検索（PR 24）は条件だけでは選べない（当たった問題を渡して始める）', () => {
    expect(countMatching(questions, LearningRecords.from([]), criteria({ status: 'search' }), REVIEW)).toBe(0);
  });

  it('未回答だけ＋順番どおりなら、続きの未回答から出る', () => {
    const records = LearningRecords.from([
      answerTo(questions.find((q) => q.id === 'GK01-0001')!, { at: '2026-12-01T00:00:00Z', correct: false }),
      answerTo(questions.find((q) => q.id === 'GK01-0002')!, { at: '2026-12-01T00:00:00Z', correct: true }),
    ]);
    const ids = selectQuestions(questions, records, criteria({ status: 'unanswered', limit: 2 }), new SeededRandom(), REVIEW);
    expect(numbersOf(ids)).toBe('GK01-0003 GK01-0004');
    expect(countMatching(questions, records, criteria({ status: 'unanswered' }), REVIEW)).toBe(18);
  });

  it('間違いノート: 一度でも間違え、まだ2回続けて正解していない問題だけ', () => {
    const q = (id: string) => questions.find((x) => x.id === id)!;
    const records = LearningRecords.from([
      answerTo(q('GK01-0001'), { at: '2026-12-01T00:00:00Z', correct: false }),
      answerTo(q('GK01-0002'), { at: '2026-12-01T00:00:00Z', correct: false }),
      answerTo(q('GK01-0002'), { at: '2026-12-02T00:00:00Z', correct: true }),
      answerTo(q('GK01-0002'), { at: '2026-12-03T00:00:00Z', correct: true }), // 卒業
      answerTo(q('GK02-0005'), { at: '2026-12-01T00:00:00Z', correct: false }),
      answerTo(q('GK02-0005'), { at: '2026-12-02T00:00:00Z', correct: true }),
      answerTo(q('GK02-0006'), { at: '2026-12-01T00:00:00Z', correct: true }), // 間違えていない
    ]);
    const ids = selectQuestions(questions, records, criteria({ status: 'mistakes' }), new SeededRandom(), REVIEW);
    expect(numbersOf(ids)).toBe('GK01-0001 GK02-0005');
  });

  it('ブックマーク: ☆ が付いている問題だけ（外したものは入らない）', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    const later = new Date('2026-12-02T00:00:00Z');
    const records = LearningRecords.from(
      [],
      [
        Bookmark.create(QuestionId.parse('GK02-0003'), true, now),
        Bookmark.create(QuestionId.parse('GK01-0007'), true, now),
        Bookmark.create(QuestionId.parse('GK01-0004'), false, now),
      ],
    );
    expect(numbersOf(selectQuestions(questions, records, criteria({ status: 'bookmarked' }), new SeededRandom(), REVIEW))).toBe('GK01-0007 GK02-0003');
    const unmarked = LearningRecords.from([], [Bookmark.create(QuestionId.parse('GK02-0003'), true, now), Bookmark.create(QuestionId.parse('GK02-0003'), false, later)]);
    expect(countMatching(questions, unmarked, criteria({ status: 'bookmarked' }), REVIEW)).toBe(0);
  });

  it('復習の日が来た問題: 一度でも間違え、予定日が今日以前の問題だけ', () => {
    const q = (id: string) => questions.find((x) => x.id === id)!;
    const records = LearningRecords.from([
      answerTo(q('GK01-0003'), { at: '2026-12-04T10:00:00+09:00', correct: false }), // 予定日 12/5（今日）
      answerTo(q('GK02-0001'), { at: '2026-12-01T10:00:00+09:00', correct: false }), // 予定日 12/2（過ぎた）
      answerTo(q('GK01-0002'), { at: '2026-12-05T10:00:00+09:00', correct: false }), // 予定日 12/6（まだ）
      answerTo(q('GK01-0004'), { at: '2026-12-01T10:00:00+09:00', correct: false }),
      answerTo(q('GK01-0004'), { at: '2026-12-02T10:00:00+09:00', correct: true }), // 次は 12/5（今日）
      answerTo(q('GK01-0005'), { at: '2026-12-01T10:00:00+09:00', correct: true }), // 間違えていない
    ]);
    const ids = selectQuestions(questions, records, criteria({ status: 'due' }), new SeededRandom(), REVIEW);
    expect(numbersOf(ids)).toBe('GK01-0003 GK01-0004 GK02-0001');
    expect(countMatching(questions, records, criteria({ status: 'due', subjects: ['GK02'] }), REVIEW)).toBe(1);
    const tomorrow = { ...REVIEW, today: LocalDate.of(2026, 12, 6) };
    expect(countMatching(questions, records, criteria({ status: 'due' }), tomorrow)).toBe(4);
  });

  it('今日のメニュー: 復習の日が来た問題を先に、続けて未回答を順番どおり（答えた・まだ復習の日でない問題は入らない）', () => {
    const q = (id: string) => questions.find((x) => x.id === id)!;
    const records = LearningRecords.from([
      answerTo(q('GK02-0001'), { at: '2026-12-01T10:00:00+09:00', correct: false }), // 予定日 12/2（過ぎた）
      answerTo(q('GK01-0001'), { at: '2026-12-01T10:00:00+09:00', correct: true }), // 答えた
      answerTo(q('GK01-0002'), { at: '2026-12-05T10:00:00+09:00', correct: false }), // 予定日 12/6（まだ）
    ]);
    const ids = selectQuestions(questions, records, criteria({ status: 'today', limit: 4 }), new SeededRandom(), REVIEW);
    expect(numbersOf(ids)).toBe('GK02-0001 GK01-0003 GK01-0004 GK01-0005');
    expect(countMatching(questions, records, criteria({ status: 'today' }), REVIEW)).toBe(18);
  });

  it('シャッフル: 全体を並べ替えてから問題数で切る（同じ種なら同じ順）', () => {
    const all = selectQuestions(questions, none, criteria({ order: 'shuffled' }), new SeededRandom(5), REVIEW);
    expect(all).toHaveLength(20);
    expect(new Set(all).size).toBe(20);
    expect(numbersOf(all)).not.toBe(numbersOf(selectQuestions(questions, none, criteria(), new SeededRandom(), REVIEW)));
    const five = selectQuestions(questions, none, criteria({ order: 'shuffled', limit: 5 }), new SeededRandom(5), REVIEW);
    expect(five).toEqual(all.slice(0, 5));
  });

  it('科目を混ぜる（PR 29）: 科目の中は番号の順のまま、残りの数に比例して混ぜる', () => {
    expect(numbersOf(selectQuestions(questions, none, criteria({ order: 'mixed', limit: 5 }), new SeededRandom(), REVIEW))).toBe(
      'GK01-0001 GK02-0001 GK01-0002 GK02-0002 GK01-0003',
    );
    // GK01 は残り 2問、GK02 は 10問 → 6問ごとに1問。追加した問題は、その科目の教材の問題の後
    const answered = LearningRecords.from(questions.filter((q) => q.subject === 'GK01' && q.number <= 8).map((q) => answerTo(q, { at: '2026-12-05T00:00:00Z' })));
    const rest = criteria({ order: 'mixed', status: 'unanswered' });
    const ids = selectQuestions(questions, answered, rest, new SeededRandom(), REVIEW);
    expect(ids.slice(0, 6).filter((id) => id.startsWith('GK01'))).toEqual(['GK01-0009']);
    expect(ids.slice(6).filter((id) => id.startsWith('GK01'))).toEqual(['GK01-0010']);
    const withAdded = selectQuestions([fictionalAddedQuestionModel('T1', 1, 'GK01'), ...questions], answered, rest, new SeededRandom(), REVIEW);
    expect(withAdded.filter((id) => !id.startsWith('GK02'))).toEqual(['GK01-0009', 'GK01-0010', 'T1-0001']);
  });

  it('科目を混ぜて毎日続けると、科目ごとの残りの数の差が開かない（端数は次の日に戻る）', () => {
    let left = (['GK01', 'GK02', 'GK03'] as const).flatMap((subject) => Array.from({ length: 30 }, (_, i) => fictionalQuestionModel(subject, i + 1)));
    while (left.length > 0) {
      const today = new Set(selectQuestions(left, none, criteria({ order: 'mixed', limit: 10 }), new SeededRandom(), REVIEW));
      left = left.filter((q) => !today.has(q.id));
      const rest = (['GK01', 'GK02', 'GK03'] as const).map((s) => left.filter((q) => q.subject === s).length);
      expect(Math.max(...rest) - Math.min(...rest)).toBeLessThanOrEqual(1);
    }
  });

  it('今日のメニューで科目を混ぜても、復習の日が来た問題が先（それぞれの中で混ぜる）', () => {
    const q = (id: string) => questions.find((x) => x.id === id)!;
    const records = LearningRecords.from(['GK01-0001', 'GK01-0002', 'GK02-0001'].map((id) => answerTo(q(id), { at: '2026-12-01T10:00:00+09:00', correct: false })));
    const ids = selectQuestions(questions, records, criteria({ status: 'today', order: 'mixed', limit: 5 }), new SeededRandom(), REVIEW);
    expect(numbersOf(ids)).toBe('GK01-0001 GK02-0001 GK01-0002 GK02-0002 GK01-0003');
  });

  it('5分だけ解く（PR 31）は今日のメニューと同じ選び方・並び方', () => {
    const q = (id: string) => questions.find((x) => x.id === id)!;
    const records = LearningRecords.from([answerTo(q('GK02-0005'), { at: '2026-12-01T10:00:00+09:00', correct: false }), answerTo(q('GK01-0001'), { at: '2026-12-01T10:00:00+09:00' })]);
    const ids = selectQuestions(questions, records, shortQuizCriteria(4), new SeededRandom(), REVIEW);
    expect(numbersOf(ids)).toBe('GK02-0005 GK01-0002 GK02-0001 GK01-0003');
    expect(countMatching(questions, records, shortQuizCriteria(4), REVIEW)).toBe(19);
  });

  it('問題数が条件に合う数より多ければ、合う数だけ', () => {
    expect(selectQuestions(questions, none, criteria({ subjects: ['GK01'], limit: 30 }), new SeededRandom(), REVIEW)).toHaveLength(10);
  });
});

describe('countMatching', () => {
  it('問題数の上限は数えない（「該当 n問」）', () => {
    expect(countMatching(questions, none, criteria({ limit: 5 }), REVIEW)).toBe(20);
    expect(countMatching(questions, none, criteria({ difficulties: ['basic'] }), REVIEW)).toBe(6);
    expect(countMatching([], none, criteria(), REVIEW)).toBe(0);
  });
});
