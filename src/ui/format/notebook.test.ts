import { describe, expect, it } from 'vitest';
import { LearningRecord } from '../../domain/learning/LearningRecord';
import { SUBJECT_CODES } from '../../domain/question/SubjectCode';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { LocalDate } from '../../domain/shared/LocalDate';
import {
  countBySubject,
  dueText,
  lastResult,
  NOTEBOOK_TAB_LABEL_PARTS,
  NOTEBOOK_TAB_NAMES,
  NOTEBOOK_TABS,
  notebookTabOf,
  confirmRuleText,
  examDateRuleText,
  reviewRuleText,
  streakText,
} from './notebook';

const question = fictionalQuestionModel('GK02', 3);

function recordOf(results: readonly boolean[]): LearningRecord {
  return LearningRecord.of(
    question.id,
    results.map((correct, i) => answerTo(question, { at: `2026-12-1${i}T03:00:00.000Z`, correct })),
  );
}

describe('復習（復習の日・間違いノート・ブックマーク）の表示', () => {
  it('タブは ?tab= から。知らない値・無いときは間違いノート', () => {
    expect(notebookTabOf('due')).toBe('due');
    expect(notebookTabOf('bookmarks')).toBe('bookmarks');
    expect(notebookTabOf('mistakes')).toBe('mistakes');
    expect(notebookTabOf(null)).toBe('mistakes');
    expect(notebookTabOf('later')).toBe('mistakes');
  });

  it('タブの名前の区切りはつなげるとタブの名前', () => {
    for (const tab of NOTEBOOK_TABS) expect(NOTEBOOK_TAB_LABEL_PARTS[tab].join('')).toBe(NOTEBOOK_TAB_NAMES[tab]);
  });

  it('予定日は「今日」か「n日前」', () => {
    const today = LocalDate.of(2026, 12, 10);
    expect(dueText(LocalDate.of(2026, 12, 10), today)).toBe('予定日 今日');
    expect(dueText(LocalDate.of(2026, 12, 7), today)).toBe('予定日 3日前');
    expect(dueText(LocalDate.of(2026, 11, 30), today)).toBe('予定日 10日前');
  });

  it('復習の日の決まりは間隔の設定から', () => {
    expect(reviewRuleText([1, 3, 7, 14, 30])).toBe('間違えた問題は翌日に復習の日が来ます。予定日以降に正解するたびに 3・7・14・30日後へ延び、最後まで正解すると外れます。');
    expect(reviewRuleText([2, 5])).toBe('間違えた問題は2日後に復習の日が来ます。予定日以降に正解するたびに 5日後へ延び、最後まで正解すると外れます。');
    expect(reviewRuleText([1])).toBe('間違えた問題は翌日に復習の日が来ます。予定日以降に正解すると外れます。');
  });

  it('一度も間違えていない問題の確認と、試験日に合わせる決まりは日数から作る（PR 28）', () => {
    expect(confirmRuleText(21)).toBe('一度も間違えていない問題も、初めて正解した日の21日後に1回だけ確認します。');
    expect(examDateRuleText(10)).toBe('試験日を設定していれば、間違えたことのある問題を試験の直前10日にもう一度解けるよう、予定日を分けて早めます。');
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
