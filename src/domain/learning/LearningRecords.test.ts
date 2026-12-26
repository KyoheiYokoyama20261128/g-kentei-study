import { describe, expect, it } from 'vitest';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import type { ChoiceKey } from '../question/ChoiceKey';
import { QuestionId } from '../question/QuestionId';
import { SUBJECT_CODES } from '../question/SubjectCode';
import { ValidationError } from '../shared/errors';
import { AnswerMark } from './AnswerMark';
import { Bookmark } from './Bookmark';
import { LearningRecord, MISTAKE_GRADUATION_STREAK, REPEATED_MISTAKE_COUNT } from './LearningRecord';
import { SLOW_ANSWER_MS } from './slowAnswer';
import { LearningRecords, latestAccuracy } from './LearningRecords';

const q1 = fictionalQuestionModel('GK01', 1);
const q2 = fictionalQuestionModel('GK01', 2);
const q3 = fictionalQuestionModel('GK02', 1);

describe('LearningRecord', () => {
  it('回答を時刻の順に並べ、そこから回数・最新・連続正解を導く', () => {
    const record = LearningRecord.of(q1.id, [
      answerTo(q1, { at: '2026-12-03T00:00:00Z', correct: true }),
      answerTo(q1, { at: '2026-12-01T00:00:00Z', correct: false }),
      answerTo(q1, { at: '2026-12-02T00:00:00Z', correct: true }),
    ]);
    expect(record.isAnswered()).toBe(true);
    expect(record.attemptCount()).toBe(3);
    expect(record.correctCount()).toBe(2);
    expect(record.latest()?.answeredAt.toISOString()).toBe('2026-12-03T00:00:00.000Z');
    expect(record.isLatestCorrect()).toBe(true);
    expect(record.firstAnsweredAt()?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(record.consecutiveCorrect()).toBe(2);
  });

  it('答えていない問題の記録は空', () => {
    const record = LearningRecord.of(q1.id, []);
    expect(record.isAnswered()).toBe(false);
    expect(record.latest()).toBeNull();
    expect(record.isLatestCorrect()).toBe(false);
    expect(record.firstAnsweredAt()).toBeNull();
    expect(record.consecutiveCorrect()).toBe(0);
  });

  it('withAnswer は回答を足した新しい記録を返す（元は変えない）', () => {
    const empty = LearningRecord.of(q1.id, []);
    const next = empty.withAnswer(answerTo(q1, { at: '2026-12-01T00:00:00Z', correct: false }));
    expect(empty.attemptCount()).toBe(0);
    expect(next.attemptCount()).toBe(1);
    expect(next.consecutiveCorrect()).toBe(0);
  });

  it('ほかの問題の回答・ブックマークが混ざっていれば ValidationError', () => {
    expect(() => LearningRecord.of(q1.id, [answerTo(q2, { at: '2026-12-01T00:00:00Z' })])).toThrow(ValidationError);
    expect(() => LearningRecord.of(q1.id, [], Bookmark.create(q2.id, true, new Date('2026-12-01T00:00:00Z')))).toThrow(ValidationError);
  });

  describe('間違いノート（2回続けて正解したら卒業。design.md 8.2 Q7）', () => {
    const at = (day: number) => `2026-12-${String(day).padStart(2, '0')}T00:00:00Z`;
    const recordOf = (results: boolean[]) => LearningRecord.of(q1.id, results.map((correct, i) => answerTo(q1, { at: at(i + 1), correct })));

    it('一度も間違えていなければ載らない（答えていない問題も）', () => {
      expect(recordOf([]).isInMistakeNotebook()).toBe(false);
      expect(recordOf([true]).isInMistakeNotebook()).toBe(false);
      expect(recordOf([true, true, true]).isInMistakeNotebook()).toBe(false);
    });

    it('間違えたら載り、その後に2回続けて正解したら卒業する', () => {
      expect(MISTAKE_GRADUATION_STREAK).toBe(2);
      expect(recordOf([false]).isInMistakeNotebook()).toBe(true);
      expect(recordOf([false, true]).isInMistakeNotebook()).toBe(true);
      expect(recordOf([false, true, true]).isInMistakeNotebook()).toBe(false);
      expect(recordOf([true, false, true, true]).isInMistakeNotebook()).toBe(false);
    });

    it('途中でまた間違えたら数え直し、卒業した後に間違えたら戻る', () => {
      expect(recordOf([false, true, false, true]).isInMistakeNotebook()).toBe(true);
      expect(recordOf([false, true, true, false]).isInMistakeNotebook()).toBe(true);
      expect(recordOf([false, true, true, false, true, true]).isInMistakeNotebook()).toBe(false);
    });

    it('同じ日の2回の正解でも卒業する', () => {
      const record = LearningRecord.of(q1.id, [
        answerTo(q1, { at: '2026-12-01T09:00:00Z', correct: false }),
        answerTo(q1, { at: '2026-12-01T09:05:00Z', correct: true }),
        answerTo(q1, { at: '2026-12-01T09:10:00Z', correct: true }),
      ]);
      expect(record.isInMistakeNotebook()).toBe(false);
      expect(record.hasMistake()).toBe(true);
    });
  });

  describe('「自信なし」の印（PR 20）', () => {
    const at = (day: number) => `2026-12-${String(day).padStart(2, '0')}T00:00:00Z`;
    const unsure = (answerId: string, value = true, day = 20) =>
      AnswerMark.create({ answerId, questionId: q1.id, unsure: value, now: new Date(at(day)) });
    /** [正解か, 自信なしか] の並びから（回答の ID は u-1, u-2, …） */
    const recordOf = (results: readonly [boolean, boolean][]) =>
      LearningRecord.of(
        q1.id,
        results.map(([correct], i) => answerTo(q1, { at: at(i + 1), correct, id: `u-${i + 1}` })),
        null,
        results.flatMap(([, isUnsure], i) => (isUnsure ? [unsure(`u-${i + 1}`)] : [])),
      );

    it('自信なしの正解は間違いノートに載り、正答率（最新の回答が正解）では正解のまま', () => {
      const record = recordOf([[true, true]]);
      expect(record.isUnsure('u-1')).toBe(true);
      expect(record.isConfidentlyCorrect(record.answers[0]!)).toBe(false);
      expect(record.hasMistake()).toBe(true);
      expect(record.isInMistakeNotebook()).toBe(true);
      expect(record.isLatestCorrect()).toBe(true);
      expect(record.correctCount()).toBe(1);
    });

    it('卒業は自信ありの正解が2回続いたとき。自信なしの正解で連続が途切れる', () => {
      expect(recordOf([[false, false], [true, false], [true, true]]).consecutiveCorrect()).toBe(0);
      expect(recordOf([[false, false], [true, false], [true, true]]).isInMistakeNotebook()).toBe(true);
      expect(recordOf([[false, false], [true, true], [true, false]]).isInMistakeNotebook()).toBe(true);
      expect(recordOf([[true, true], [true, false], [true, false]]).isInMistakeNotebook()).toBe(false);
      expect(recordOf([[true, true], [true, false], [true, false], [true, true]]).isInMistakeNotebook()).toBe(true);
    });

    it('印を外せば普通の正解に戻る（後から更新した印を使う）。間違いに付けた印は変わらず間違い', () => {
      const record = recordOf([[true, true]]);
      expect(record.withMark(unsure('u-1', false, 21)).isInMistakeNotebook()).toBe(false);
      expect(record.withMark(unsure('u-1', false, 19)).isInMistakeNotebook()).toBe(true);
      expect(recordOf([[false, true]]).isInMistakeNotebook()).toBe(true);
    });

    it('回答・ブックマークを足しても印は残る。ほかの問題の印は ValidationError', () => {
      const record = recordOf([[true, true]]);
      expect(record.withAnswer(answerTo(q1, { at: at(5), correct: true })).isUnsure('u-1')).toBe(true);
      expect(record.withBookmark(Bookmark.create(q1.id, true, new Date(at(5)))).isUnsure('u-1')).toBe(true);
      expect(() => LearningRecord.of(q1.id, [], null, [AnswerMark.create({ answerId: 'x', questionId: q2.id, unsure: true, now: new Date(at(1)) })])).toThrow(
        ValidationError,
      );
    });
  });

  describe('同じ誤りの繰り返し（PR 22）', () => {
    const correct = q1.correctKey;
    const [w1, w2] = (['a', 'b', 'c', 'd'] as const).filter((k) => k !== correct);
    /** 選んだ肢の並び（教材の記号）から記録を作る */
    const recordOf = (...keys: ChoiceKey[]) =>
      LearningRecord.of(q1.id, keys.map((chosenKey, i) => answerTo(q1, { at: `2026-12-${String(i + 1).padStart(2, '0')}T00:00:00Z`, chosenKey })));

    it('誤りの肢ごとに選んだ回数を数え、2回以上のものを回数の多い順に', () => {
      expect(REPEATED_MISTAKE_COUNT).toBe(2);
      const record = recordOf(w1!, w2!, w2!, w1!, w2!);
      expect(record.wrongCountOf(w1!)).toBe(2);
      expect(record.wrongCountOf(correct)).toBe(0);
      expect(record.repeatedMistakes()).toEqual([
        { key: w2, count: 3 },
        { key: w1, count: 2 },
      ]);
      expect(recordOf(w1!, w2!).repeatedMistakes()).toEqual([]);
    });

    it('間違いノートにある間だけ。卒業したら外れ、また間違えたら前の回数も合わせて数える', () => {
      expect(recordOf(w1!, w1!).hasRepeatedMistake()).toBe(true);
      expect(recordOf(w1!, w1!, correct).hasRepeatedMistake()).toBe(true);
      expect(recordOf(w1!, w1!, correct, correct).hasRepeatedMistake()).toBe(false);
      expect(recordOf(w1!, w1!, correct, correct, w2!).hasRepeatedMistake()).toBe(true);
      expect(recordOf(w1!, w2!).hasRepeatedMistake()).toBe(false);
    });
  });

  it('時間がかかった問題: 最新の回答が正解で60秒より長い（ちょうど60秒は入らない。間違いは入らない）。PR 21', () => {
    expect(SLOW_ANSWER_MS).toBe(60_000);
    const recordOf = (...list: [boolean, number][]) =>
      LearningRecord.of(q1.id, list.map(([correct, elapsedMs], i) => answerTo(q1, { at: `2026-12-0${i + 1}T00:00:00Z`, correct, elapsedMs })));
    expect(LearningRecord.of(q1.id, []).isSlowCorrect(SLOW_ANSWER_MS)).toBe(false);
    expect(recordOf([true, 60_001]).isSlowCorrect(SLOW_ANSWER_MS)).toBe(true);
    expect(recordOf([true, 60_000]).isSlowCorrect(SLOW_ANSWER_MS)).toBe(false);
    expect(recordOf([false, 90_000]).isSlowCorrect(SLOW_ANSWER_MS)).toBe(false);
    expect(recordOf([true, 90_000], [true, 30_000]).isSlowCorrect(SLOW_ANSWER_MS)).toBe(false);
    expect(recordOf([true, 30_000], [true, 90_000]).isSlowCorrect(SLOW_ANSWER_MS)).toBe(true);
    expect(recordOf([true, 30_000], [true, 90_000]).totalElapsedMs()).toBe(120_000);
  });

  it('ブックマーク: ☆ が付いているか（外したものは付いていない）。回答を足しても残る', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    expect(LearningRecord.of(q1.id, []).isBookmarked()).toBe(false);
    const marked = LearningRecord.of(q1.id, [], Bookmark.create(q1.id, true, now));
    expect(marked.isBookmarked()).toBe(true);
    expect(marked.withAnswer(answerTo(q1, { at: '2026-12-02T00:00:00Z' })).isBookmarked()).toBe(true);
    expect(marked.withBookmark(Bookmark.create(q1.id, false, now)).isBookmarked()).toBe(false);
  });
});

describe('LearningRecords', () => {
  const answers = [
    answerTo(q1, { at: '2026-12-01T00:00:00Z', correct: false }),
    answerTo(q1, { at: '2026-12-02T00:00:00Z', correct: true }),
    answerTo(q2, { at: '2026-12-02T00:00:00Z', correct: false }),
    answerTo(q3, { at: '2026-12-02T00:00:00Z', correct: true }),
    // 取り込みを消した問題の記録（数えない）
    answerTo(fictionalQuestionModel('GK05', 9), { at: '2026-12-02T00:00:00Z', correct: true }),
  ];
  const records = LearningRecords.from(answers);

  it('問題ごとの記録を返す（答えていなければ空の記録）', () => {
    expect(records.of(q1.id).attemptCount()).toBe(2);
    expect(records.of(QuestionId.of('GK06', 1)).isAnswered()).toBe(false);
  });

  it('科目ごとに、問題の数・回答済み・最新の回答が正解の数を数える（いまある問題だけ）', () => {
    const overview = records.overview([q1, q2, q3, fictionalQuestionModel('GK02', 2)]);
    expect(overview.subjects.map((s) => s.subject)).toEqual([...SUBJECT_CODES]);
    expect(overview.subjects[0]).toEqual({ subject: 'GK01', questionCount: 2, answeredCount: 2, latestCorrectCount: 1 });
    expect(overview.subjects[1]).toEqual({ subject: 'GK02', questionCount: 2, answeredCount: 1, latestCorrectCount: 1 });
    expect(overview.subjects[4]).toEqual({ subject: 'GK05', questionCount: 0, answeredCount: 0, latestCorrectCount: 0 });
    expect(overview.total).toEqual({ questionCount: 4, answeredCount: 3, latestCorrectCount: 2 });
  });
});

describe('latestAccuracy', () => {
  it('回答済みのうち最新が正解の割合。答えていなければ null', () => {
    expect(latestAccuracy({ answeredCount: 4, latestCorrectCount: 3 })).toBe(0.75);
    expect(latestAccuracy({ answeredCount: 2, latestCorrectCount: 0 })).toBe(0);
    expect(latestAccuracy({ answeredCount: 0, latestCorrectCount: 0 })).toBeNull();
  });
});

describe('LearningRecords: 間違いノートとブックマーク', () => {
  it('ブックマークは問題ごとに後から更新したものを使う', () => {
    const records = LearningRecords.from(
      [],
      [
        Bookmark.create(q1.id, false, new Date('2026-12-02T00:00:00Z')),
        Bookmark.create(q1.id, true, new Date('2026-12-01T00:00:00Z')),
        Bookmark.create(q2.id, true, new Date('2026-12-01T00:00:00Z')),
      ],
    );
    expect(records.of(q1.id).isBookmarked()).toBe(false);
    expect(records.of(q2.id).isBookmarked()).toBe(true);
    expect(records.of(q2.id).isAnswered()).toBe(false);
  });

  it('印は問題ごとにまとめて渡す。自信なしで正解した問題も間違いノートに載る', () => {
    const answer = answerTo(q2, { at: '2026-12-01T00:00:00Z', correct: true, id: 'm-1' });
    const records = LearningRecords.from(
      [answerTo(q1, { at: '2026-12-01T00:00:00Z', correct: true }), answer],
      [],
      [AnswerMark.create({ answerId: 'm-1', questionId: q2.id, unsure: true, now: new Date('2026-12-01T00:00:01Z') })],
    );
    expect(records.of(q2.id).isUnsure('m-1')).toBe(true);
    expect(records.notebook([q1, q2]).mistakes.map((e) => e.question.id)).toEqual([q2.id]);
  });

  it('notebook: いまある問題だけを、渡した問題の順で', () => {
    const removed = fictionalQuestionModel('GK05', 9);
    const records = LearningRecords.from(
      [
        answerTo(q3, { at: '2026-12-01T00:00:00Z', correct: false }),
        answerTo(q1, { at: '2026-12-01T00:00:00Z', correct: false }),
        answerTo(removed, { at: '2026-12-01T00:00:00Z', correct: false }),
      ],
      [Bookmark.create(q2.id, true, new Date('2026-12-01T00:00:00Z')), Bookmark.create(removed.id, true, new Date('2026-12-01T00:00:00Z'))],
    );
    const notebook = records.notebook([q1, q2, q3]);
    expect(notebook.mistakes.map((e) => e.question.id)).toEqual([q1.id, q3.id]);
    expect(notebook.bookmarks.map((e) => e.question.id)).toEqual([q2.id]);
    expect(notebook.mistakes[0]!.record.attemptCount()).toBe(1);
  });
});
