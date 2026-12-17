import { describe, expect, it } from 'vitest';
import { LearningRecord } from '../../domain/learning/LearningRecord';
import { SUBJECT_CODES } from '../../domain/question/SubjectCode';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { countBySubject, lastResult, notebookTabOf, streakText } from './notebook';

const question = fictionalQuestionModel('GK02', 3);

function recordOf(results: readonly boolean[]): LearningRecord {
  return LearningRecord.of(
    question.id,
    results.map((correct, i) => answerTo(question, { at: `2026-12-1${i}T03:00:00.000Z`, correct })),
  );
}

describe('間違いノート・ブックマークの表示', () => {
  it('タブは ?tab= から。知らない値・無いときは間違いノート', () => {
    expect(notebookTabOf('bookmarks')).toBe('bookmarks');
    expect(notebookTabOf('mistakes')).toBe('mistakes');
    expect(notebookTabOf(null)).toBe('mistakes');
    expect(notebookTabOf('due')).toBe('mistakes');
  });

  it('連続正解は最新から数えた数と、外れるまでの数', () => {
    expect(streakText(recordOf([false]))).toBe('連続正解 0 / 2');
    expect(streakText(recordOf([false, true]))).toBe('連続正解 1 / 2');
    expect(streakText(recordOf([false, true, true, true]))).toBe('連続正解 2 / 2');
  });

  it('最後の回答は記号と文字で。答えていなければ「未回答」', () => {
    expect(lastResult(recordOf([]))).toEqual({ kind: 'none', text: '未回答' });
    expect(lastResult(recordOf([false, true]))).toEqual({ kind: 'correct', text: '○ 正解' });
    expect(lastResult(recordOf([true, false]))).toEqual({ kind: 'wrong', text: '✗ 不正解' });
  });

  it('科目ごとの数は科目の順で、0問の科目は入れない', () => {
    const entries = [fictionalQuestionModel('GK05', 1), fictionalQuestionModel('GK02', 1), fictionalQuestionModel('GK05', 2)].map((q) => ({
      question: q,
      record: LearningRecord.of(q.id, []),
    }));
    expect(countBySubject(entries, SUBJECT_CODES)).toEqual([
      { subject: 'GK02', count: 1 },
      { subject: 'GK05', count: 2 },
    ]);
    expect(countBySubject([], SUBJECT_CODES)).toEqual([]);
  });
});
