import { describe, expect, it } from 'vitest';
import { fictionalAddedQuestionModel } from '../../testing/fictionalPack';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { SeededRandom } from '../../testing/SeededRandom';
import { CERTIFICATIONS } from '../../config/certifications';
import { subjectsOf } from '../question/Certification';
import type { Question } from '../question/Question';
import { QuestionId } from '../question/QuestionId';
import { TEXTBOOK_SUBJECT_CODES, type SubjectCode } from '../question/SubjectCode';
import { mockExamPool, selectForMockExam } from './selectForMockExam';

const book = (subject: SubjectCode, count: number) => Array.from({ length: count }, (_, i) => fictionalQuestionModel(subject, i + 1));
const allBooks = TEXTBOOK_SUBJECT_CODES.flatMap((s) => book(s, 150));
/** 追加した問題（科目は subject） */
const addedOf = (subject: SubjectCode, count: number) => Array.from({ length: count }, (_, i) => fictionalAddedQuestionModel('T1', i + 1, subject));
const countBySubject = (ids: readonly QuestionId[]) => {
  const counts: Record<string, number> = {};
  for (const id of ids) {
    const subject = QuestionId.subjectOf(id) ?? 'added';
    counts[subject] = (counts[subject] ?? 0) + 1;
  }
  return counts;
};
const sortedCounts = (ids: readonly QuestionId[]) => Object.values(countBySubject(ids)).sort((a, b) => b - a);

describe('selectForMockExam', () => {
  it.each([
    [145, [25, 24, 24, 24, 24, 24]],
    [58, [10, 10, 10, 10, 9, 9]],
    [29, [5, 5, 5, 5, 5, 4]],
  ])('%i問は6科目から均等（余りは乱数の科目に1問ずつ）', (count, expected) => {
    const ids = selectForMockExam(allBooks, { questionCount: count, timeLimitMs: 1 }, new SeededRandom(3));
    expect(ids).toHaveLength(count);
    expect(new Set(ids).size).toBe(count);
    expect(sortedCounts(ids)).toEqual(expected);
  });

  it('余りの科目は乱数で決まる（決まった乱数なら同じ結果）', () => {
    const preset = { questionCount: 29, timeLimitMs: 1 };
    const subjectsWithFour = (seed: number) =>
      Object.entries(countBySubject(selectForMockExam(allBooks, preset, new SeededRandom(seed))))
        .filter(([, n]) => n === 4)
        .map(([s]) => s);
    expect(selectForMockExam(allBooks, preset, new SeededRandom(7))).toEqual(selectForMockExam(allBooks, preset, new SeededRandom(7)));
    const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap(subjectsWithFour));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('並びは科目の順で、科目の中はランダム', () => {
    const ids = selectForMockExam(allBooks, { questionCount: 29, timeLimitMs: 1 }, new SeededRandom(5));
    const subjects = ids.map((id) => QuestionId.subjectOf(id));
    expect(subjects).toEqual([...subjects].sort());
    const gk01 = ids.filter((id) => QuestionId.subjectOf(id) === 'GK01');
    expect(gk01).not.toEqual([...gk01].sort());
  });

  it('取り込んだ科目だけで均等にする', () => {
    const ids = selectForMockExam([...book('GK02', 150), ...book('GK05', 150)], { questionCount: 29, timeLimitMs: 1 }, new SeededRandom(1));
    expect(ids).toHaveLength(29);
    expect(Object.keys(countBySubject(ids)).sort()).toEqual(['GK02', 'GK05']);
    expect(sortedCounts(ids)).toEqual([15, 14]);
  });

  it('足りない科目の分はほかの科目から足し、全部で足りなければある分だけ', () => {
    const few = [...book('GK01', 2), ...book('GK02', 150)];
    const ids = selectForMockExam(few, { questionCount: 29, timeLimitMs: 1 }, new SeededRandom(1));
    expect(countBySubject(ids)).toEqual({ GK01: 2, GK02: 27 });
    expect(selectForMockExam(book('GK04', 10), { questionCount: 29, timeLimitMs: 1 }, new SeededRandom(1))).toHaveLength(10);
    expect(selectForMockExam([], { questionCount: 29, timeLimitMs: 1 }, new SeededRandom(1))).toEqual([]);
  });

  it('追加した問題（source: added）は選ばない', () => {
    const ids = selectForMockExam([...addedOf('GK03', 150), ...book('GK01', 150)], { questionCount: 29, timeLimitMs: 1 }, new SeededRandom(1));
    expect(countBySubject(ids)).toEqual({ GK01: 29 });
  });
});

describe('mockExamPool', () => {
  it('教材の PDF の問題の数を、問題のある科目だけ科目の順で', () => {
    expect(mockExamPool([...book('GK05', 3), ...addedOf('GK02', 5), ...book('GK01', 150)])).toEqual([
      { subject: 'GK01', count: 150 },
      { subject: 'GK05', count: 3 },
    ]);
    expect(mockExamPool([])).toEqual([]);
  });
});

describe('比で選ぶ模試（情報セキュリティマネジメント試験。PR 35）', () => {
  const { rule } = CERTIFICATIONS.sg.mockExam;
  const sgOf = (subject: SubjectCode, count: number, from = 1) =>
    Array.from({ length: count }, (_, i) => fictionalAddedQuestionModel('S1', from + i, subject));
  const all = subjectsOf('sg').flatMap((s, i) => sgOf(s, 30, i * 100 + 1));
  const subjectsIn = (questions: readonly Question[], count: number, seed = 1) => {
    const byId = new Map(questions.map((q) => [q.id, q.subject]));
    return selectForMockExam(questions, { questionCount: count, timeLimitMs: 1 }, new SeededRandom(seed), rule).map((id) => byId.get(id)!);
  };
  const counts = (subjects: readonly SubjectCode[]) => subjectsOf('sg').map((s) => subjects.filter((x) => x === s).length);

  it('60問は本番と同じ科目A 48問・科目B 12問で、科目B は最後', () => {
    const subjects = subjectsIn(all, 60);
    expect(counts(subjects)).toEqual([8, 8, 10, 6, 16, 12]);
    expect(subjects.slice(48).every((s) => s === 'SG06')).toBe(true);
  });

  it('短い長さも同じ比（端数の大きい科目から足す）', () => {
    expect(counts(subjectsIn(all, 30))).toEqual([4, 4, 5, 3, 8, 6]);
    for (const seed of [1, 2, 3]) {
      const c = counts(subjectsIn(all, 15, seed));
      expect(c.reduce((a, b) => a + b, 0)).toBe(15);
      expect(c[4]).toBe(4);
      expect(c[5]).toBe(3);
    }
  });

  it('足りない科目の分はほかの科目から足し、全部で足りなければある分だけ', () => {
    const few = [...sgOf('SG01', 20), ...sgOf('SG06', 2, 101)];
    expect(counts(subjectsIn(few, 15))).toEqual([13, 0, 0, 0, 0, 2]);
    expect(subjectsIn(few, 60)).toHaveLength(22);
    expect(mockExamPool(few, rule)).toEqual([
      { subject: 'SG01', count: 20 },
      { subject: 'SG06', count: 2 },
    ]);
  });
});
