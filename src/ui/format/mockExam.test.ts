import { describe, expect, it } from 'vitest';
import { MockExam } from '../../domain/exam/MockExam';
import type { Question } from '../../domain/question/Question';
import type { QuestionId } from '../../domain/question/QuestionId';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { mockExamOf } from '../../testing/mockExams';
import {
  activeExamText,
  dateTimeText,
  examBreakdownText,
  examHistoryText,
  examScoreText,
  examTimeText,
  finishConfirmMessage,
  gridCellLabel,
  isRemainingLow,
  poolNotes,
  presetLabel,
  remainingText,
  restartConfirmMessage,
  subjectScoreText,
  usedTimeText,
} from './mockExam';

const questions = [fictionalQuestionModel('GK01', 1), fictionalQuestionModel('GK02', 2), fictionalQuestionModel('GK02', 3)];
const byId = new Map<QuestionId, Question>(questions.map((q) => [q.id, q]));
// 端末のローカル（TZ=Asia/Tokyo）で 2026-12-17 21:05
const START = new Date('2026-12-17T12:05:00.000Z');
const preset = { questionCount: 29, timeLimitMs: 20 * 60_000 };

function exam(): MockExam {
  return mockExamOf(
    'exam-1',
    questions.map((q) => q.id),
    START,
    preset,
  );
}

describe('模試の表示の文', () => {
  it('長さ・残り時間・使った時間', () => {
    expect(presetLabel(preset)).toBe('29問・20分');
    expect(presetLabel({ questionCount: 145, timeLimitMs: 100 * 60_000 })).toBe('145問・100分');
    expect(remainingText(20 * 60_000)).toBe('20:00');
    expect(remainingText(65_001)).toBe('1:06');
    expect(remainingText(999)).toBe('0:01');
    expect(remainingText(-5)).toBe('0:00');
    expect(remainingText(100 * 60_000)).toBe('100:00');
    expect(isRemainingLow(5 * 60_000)).toBe(true);
    expect(isRemainingLow(5 * 60_000 + 1)).toBe(false);
    expect(usedTimeText(18 * 60_000 + 5_000)).toBe('18分05秒');
    expect(usedTimeText(20 * 60_000)).toBe('20分');
  });

  it('日時は端末のローカル。途中の模試は位置と締め切りの時刻', () => {
    expect(dateTimeText(START)).toBe('12/17 21:05');
    const moved = exam().moveTo(1, 0, START);
    expect(activeExamText(moved)).toBe('2 / 3問目・締め切り 21:25');
    expect(restartConfirmMessage(moved)).toBe('途中の模試（2 / 3問目・締め切り 21:25）は終了して採点します。選んだ答えは記録に残ります。');
  });

  it('結果の要約・科目ごと・これまでの結果', () => {
    const finished = exam()
      .select(questions[0]!.correctKey, START)
      .moveTo(1, 0, START)
      .select(questions[1]!.correctKey === 'a' ? 'b' : 'a', START)
      .finish(new Date(START.getTime() + 18 * 60_000 + 5_000), 0, byId);
    const result = finished.result();
    expect(examScoreText(result)).toBe('3問中 1問 正解（33%）');
    expect(examBreakdownText(result)).toBe('不正解 1問・未回答 1問');
    expect(examTimeText(result, preset)).toBe('使った時間 18分05秒（制限 20分）');
    expect(examTimeText({ usedMs: 20 * 60_000 }, preset)).toBe('時間切れ（制限 20分）');
    expect(result.bySubject.map(subjectScoreText)).toEqual([
      { name: '基礎・歴史', score: '1 / 1問（100%）' },
      { name: '機械学習', score: '0 / 2問（0%）' },
    ]);
    expect(examHistoryText(finished)).toEqual({ when: '12/17 21:23', preset: '29問・20分', score: '1 / 3問（33%）' });
  });

  it('終了の確認は、未回答・見直すの数（0 のものは言わない）', () => {
    expect(finishConfirmMessage(exam().toggleFlag(START))).toBe(
      '未回答が 3問、見直すの印が 1問あります。終了すると採点して、正解と解説を出します（未回答は不正解として数えます）。',
    );
    const all = questions.reduce((e, _, i) => e.moveTo(i, 0, START).select('a', START), exam());
    expect(finishConfirmMessage(all)).toBe('すべての問題に答えました。終了すると採点して、正解と解説を出します（未回答は不正解として数えます）。');
  });

  it('問題の一覧の読み上げ', () => {
    expect(gridCellLabel(11, true, true)).toBe('12問目・答えた・見直す');
    expect(gridCellLabel(0, false, false)).toBe('1問目・未回答');
  });

  it('出せる問題の知らせ（取り込んでいない科目・足りない数）', () => {
    const all = (['GK01', 'GK02', 'GK03', 'GK04', 'GK05', 'GK06'] as const).map((subject) => ({ subject, count: 150 }));
    expect(poolNotes(all, preset)).toEqual([]);
    expect(poolNotes([], preset)).toEqual([]);
    expect(poolNotes([{ subject: 'GK02', count: 150 }, { subject: 'GK05', count: 150 }], preset)).toEqual(['取り込んだ 2科目（GK02・GK05）だけから出します。']);
    expect(poolNotes([{ subject: 'GK02', count: 10 }], preset)).toEqual([
      '取り込んだ 1科目（GK02）だけから出します。',
      '出せる問題が 10問なので、10問で出します（時間は 20分のまま）。',
    ]);
  });
});
