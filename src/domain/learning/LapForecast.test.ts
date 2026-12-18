import { describe, expect, it } from 'vitest';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { LocalDate } from '../shared/LocalDate';
import { lapForecast } from './LapForecast';
import { LearningRecords } from './LearningRecords';

// テストは TZ=Asia/Tokyo で実行される。架空の問題だけを使う
const questions = Array.from({ length: 20 }, (_, i) => fictionalQuestionModel('GK01', i + 1));
const ids = questions.map((q) => q.id);
const today = LocalDate.of(2027, 2, 25);
const on = (day: string) => `2027-02-${day}T12:00:00+09:00`;

/** 直近7日（2/18〜2/24）に1日1問ずつ初めて答え、窓の外（2/17）と今日にも1問ずつ。0001〜0009 */
const records = LearningRecords.from([
  answerTo(questions[0]!, { at: on('17') }),
  ...['18', '19', '20', '21', '22', '23', '24'].map((day, i) => answerTo(questions[i + 1]!, { at: on(day) })),
  answerTo(questions[8]!, { at: on('25') }),
  // 2回目の回答は数えない（初めて答えた日だけ）
  answerTo(questions[0]!, { at: on('20') }),
]);

describe('lapForecast', () => {
  it('問題が無ければ null。すべてに答えていれば done', () => {
    expect(lapForecast(today, [], LearningRecords.from([]), null, 7)).toBeNull();
    const all = LearningRecords.from(questions.map((q) => answerTo(q, { at: on('20') })));
    expect(lapForecast(today, ids, all, null, 7)).toEqual({ kind: 'done', total: 20 });
  });

  it('ペースは今日を除く直近7日に初めて答えた数 ÷ 7。今日を1日目として、残りを解き終わる日を出す', () => {
    const forecast = lapForecast(today, ids, records, null, 7);
    // 答えた 9問（窓の外・今日も含む）・残り 11問・ペース 7 ÷ 7 = 1問/日 → 11日目は 3/7
    expect(forecast).toEqual({ kind: 'progress', total: 20, answered: 9, remaining: 11, pacePerDay: 1, finishOn: LocalDate.of(2027, 3, 7), exam: null });
  });

  it('試験日の前日までに終わらなければ、要る1日あたりの数と、いまより何問多く要るか', () => {
    const forecast = lapForecast(today, ids, records, LocalDate.of(2027, 3, 1), 7);
    expect(forecast?.kind === 'progress' && forecast.exam).toEqual({
      examDate: LocalDate.of(2027, 3, 1),
      daysLeft: 4,
      requiredPerDay: 3,
      onTrack: false,
      extraPerDay: 2,
    });
  });

  it('終わる見込みの日が試験日の前日まで（ちょうどを含む）なら間に合う', () => {
    // 残り 11問・1問/日 → 3/7 に終わる。試験日 3/8 なら前日の 3/7 に間に合う
    const just = lapForecast(today, ids, records, LocalDate.of(2027, 3, 8), 7);
    expect(just?.kind === 'progress' && just.exam).toMatchObject({ daysLeft: 11, requiredPerDay: 1, onTrack: true, extraPerDay: 0 });
    const late = lapForecast(today, ids, records, LocalDate.of(2027, 3, 7), 7);
    expect(late?.kind === 'progress' && late.exam).toMatchObject({ daysLeft: 10, requiredPerDay: 2, onTrack: false, extraPerDay: 1 });
  });

  it('直近に初めて答えた問題が無ければ、終わる日は出せず、間に合わない（要る数がそのまま多く要る数）', () => {
    const forecast = lapForecast(today, ids, LearningRecords.from([]), LocalDate.of(2027, 3, 1), 7);
    expect(forecast).toMatchObject({ kind: 'progress', answered: 0, remaining: 20, pacePerDay: 0, finishOn: null });
    expect(forecast?.kind === 'progress' && forecast.exam).toMatchObject({ requiredPerDay: 5, onTrack: false, extraPerDay: 5 });
  });

  it('試験日の当日・過ぎた後は試験日と比べない', () => {
    expect(lapForecast(today, ids, records, today, 7)).toMatchObject({ kind: 'progress', exam: null });
    expect(lapForecast(today, ids, records, LocalDate.of(2027, 2, 1), 7)).toMatchObject({ kind: 'progress', exam: null });
  });
});
