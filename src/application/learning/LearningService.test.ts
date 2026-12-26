import { describe, expect, it, vi } from 'vitest';
import { InMemoryLearningRecordRepository } from '../../infrastructure/repository/InMemoryLearningRecordRepository';
import { InMemoryQuestionRepository } from '../../infrastructure/repository/InMemoryQuestionRepository';
import { IntervalReviewPolicy } from '../../domain/learning/ReviewPolicy';
import { QuestionId } from '../../domain/question/QuestionId';
import { LocalDate } from '../../domain/shared/LocalDate';
import { answerTo } from '../../testing/answers';
import { FixedClock } from '../../testing/fakes';
import { fictionalAddedQuestionModel } from '../../testing/fictionalPack';
import { fictionalBook } from '../../testing/questionRepositoryContract';
import { SerialExecutor } from '../SerialExecutor';
import { LearningService } from './LearningService';

async function setup() {
  const questions = new InMemoryQuestionRepository();
  const records = new InMemoryLearningRecordRepository();
  const book = fictionalBook('GK02', [1, 2, 3]);
  await questions.saveTextbook(book.textbook, book.questions);
  const clock = new FixedClock(new Date('2026-12-17T03:00:00.000Z'));
  return { service: new LearningService(questions, records, clock, new SerialExecutor(), new IntervalReviewPolicy([1, 3, 7, 14, 30])), questions, records, book, clock };
}

describe('LearningService', () => {
  it('overview: 科目ごとの問題数・回答済み・最新の回答が正解の数', async () => {
    const { service, records, book } = await setup();
    const [q1, q2] = book.questions;
    await records.addAnswer(answerTo(q1!, { at: '2026-12-16T00:00:00.000Z', correct: false }));
    await records.addAnswer(answerTo(q1!, { at: '2026-12-17T00:00:00.000Z', correct: true }));
    await records.addAnswer(answerTo(q2!, { at: '2026-12-17T00:00:00.000Z', correct: false }));
    const overview = await service.overview();
    expect(overview.subjects.find((s) => s.subject === 'GK02')).toEqual({ subject: 'GK02', questionCount: 3, answeredCount: 2, latestCorrectCount: 1 });
    expect(overview.total).toEqual({ questionCount: 3, answeredCount: 2, latestCorrectCount: 1 });
  });

  it('stats: いまある問題の科目・分野・難易度ごとの集計（間違いノートはブックマークと別に数える）', async () => {
    const { service, records, book } = await setup();
    const [q1, q2] = book.questions;
    await records.addAnswer(answerTo(q1!, { at: '2026-12-16T00:00:00.000Z', correct: false }));
    await records.addAnswer(answerTo(q1!, { at: '2026-12-17T00:00:00.000Z', correct: true }));
    await records.addAnswer(answerTo(q2!, { at: '2026-12-17T00:00:00.000Z', correct: false }));
    await service.setBookmark(book.questions[2]!.id, true);
    const stats = await service.stats();
    expect(stats.total).toEqual({ questionCount: 3, answeredCount: 2, latestCorrectCount: 1, firstCorrectCount: 0, attemptCount: 3, correctAttemptCount: 1, mistakeCount: 2, totalElapsedMs: 90_000, slowCount: 0, repeatedMistakeCount: 0 });
    expect(stats.subjects.map((s) => s.subject)).toEqual(['GK02']);
    expect(stats.subjects[0]!.categories.map((c) => c.category)).toEqual([{ subject: 'GK02', major: '架空の大分類A' }]);
  });

  it('firstAttempts: 初めての回答だけの正答率（解き直しは数えない。取り込みを消した科目は入らない。PR 30）', async () => {
    const { service, records, questions, book } = await setup();
    await records.addAnswer(answerTo(book.questions[0]!, { at: '2026-12-16T10:00:00+09:00', correct: false }));
    await records.addAnswer(answerTo(book.questions[0]!, { at: '2026-12-17T10:00:00+09:00', correct: true }));
    const stats = await service.firstAttempts();
    expect(stats.total).toEqual({ answeredCount: 1, firstCorrectCount: 0 });
    expect(stats.weeks.map((w) => w.startsOn.toString())).toEqual(['2026-12-13']);
    await questions.deleteTextbook('GK02');
    expect((await service.firstAttempts()).total.answeredCount).toBe(0);
  });

  it('recommendations: 設定のしきい値で、次にやるべき分野と始める条件', async () => {
    const { service, records, book } = await setup();
    await records.addAnswer(answerTo(book.questions[0]!, { at: '2026-12-17T00:00:00.000Z', correct: false }));
    const list = await service.recommendations();
    // 回答済みが5問に届かないので正答率では選ばず、未回答のある分野（2問）
    expect(list).toHaveLength(1);
    expect(list[0]!.reason).toEqual({ kind: 'unanswered', count: 2 });
    expect(list[0]!.criteria).toMatchObject({ categories: [{ subject: 'GK02', major: '架空の大分類A' }], status: 'unanswered', limit: 10 });
  });

  it('dueForReview: 渡した今日に復習の日が来た問題（いまある問題だけ。科目 → 番号の順）と予定日', async () => {
    const { service, records, questions, book } = await setup();
    const [q1, q2, q3] = book.questions;
    await records.addAnswer(answerTo(q3!, { at: '2026-12-15T10:00:00+09:00', correct: false })); // 予定日 12/16
    await records.addAnswer(answerTo(q1!, { at: '2026-12-16T10:00:00+09:00', correct: false })); // 予定日 12/17
    await records.addAnswer(answerTo(q2!, { at: '2026-12-17T10:00:00+09:00', correct: false })); // 予定日 12/18
    const due = await service.dueForReview(LocalDate.of(2026, 12, 17), null);
    expect(due.map((e) => [e.question.id, e.dueOn.toString()])).toEqual([
      ['GK02-0001', '2026-12-17'],
      ['GK02-0003', '2026-12-16'],
    ]);
    expect(await service.dueForReview(LocalDate.of(2026, 12, 18), null)).toHaveLength(3);
    await questions.deleteTextbook('GK02');
    expect(await service.dueForReview(LocalDate.of(2026, 12, 18), null)).toEqual([]);
  });

  it('dueForReview: 試験日があれば、試験日以降になる予定日を仕上げの期間に早める（PR 28）', async () => {
    const { service, records, book } = await setup();
    const [q1] = book.questions;
    await records.addAnswer(answerTo(q1!, { at: '2026-12-10T10:00:00+09:00', correct: false }));
    for (const day of ['11', '14', '21']) await records.addAnswer(answerTo(q1!, { at: `2026-12-${day}T10:00:00+09:00`, correct: true }));
    // もとの予定日は 1/4。試験日 1/4 なら仕上げの期間は 12/25〜1/3 で、GK02-0001 は 12/30
    const today = LocalDate.of(2026, 12, 30);
    expect(await service.dueForReview(today, null)).toEqual([]);
    const due = await service.dueForReview(today, LocalDate.of(2027, 1, 4));
    expect(due.map((e) => [e.question.id, e.dueOn.toString()])).toEqual([['GK02-0001', '2026-12-30']]);
  });

  it('calendar: 回答の日ごとの数と続いた日数（取り込みを消した科目の回答も数える）', async () => {
    const { service, records, questions, book } = await setup();
    const [q1] = book.questions;
    await records.addAnswer(answerTo(q1!, { at: '2026-12-16T10:00:00+09:00' }));
    await records.addAnswer(answerTo(q1!, { at: '2026-12-17T10:00:00+09:00' }));
    await questions.deleteTextbook('GK02');
    const calendar = await service.calendar(LocalDate.of(2026, 12, 17));
    expect(calendar.weeks).toHaveLength(13);
    expect(calendar).toMatchObject({ todayCount: 1, currentStreak: 2, activeDays: 2, answersInRange: 2 });
  });

  it('lapForecast: いまある問題の1周の見通し（直近7日のペース・試験日との比べ。PR 26）', async () => {
    const { service, records, book } = await setup();
    await records.addAnswer(answerTo(book.questions[0]!, { at: '2026-12-16T10:00:00+09:00' }));
    const forecast = await service.lapForecast(LocalDate.of(2026, 12, 17), LocalDate.of(2026, 12, 19));
    expect(forecast).toMatchObject({ kind: 'progress', total: 3, answered: 1, remaining: 2, pacePerDay: 1 / 7 });
    expect(forecast?.kind === 'progress' && forecast.exam).toMatchObject({ daysLeft: 2, requiredPerDay: 1, onTrack: false });
    expect(await service.lapForecast(LocalDate.of(2026, 12, 17), null)).toMatchObject({ exam: null });
  });

  it('recordedPackCodes: 回答・ブックマークに残っている追加した問題の記号（問題を消した後も。教材の問題は入れない）', async () => {
    const { service, records, book } = await setup();
    expect(await service.recordedPackCodes()).toEqual([]);
    await records.addAnswer(answerTo(book.questions[0]!, { at: '2026-12-17T00:00:00.000Z', correct: true }));
    await records.addAnswer(answerTo(fictionalAddedQuestionModel('T2', 1, 'GK02'), { at: '2026-12-17T00:00:00.000Z', correct: true }));
    await records.addAnswer(answerTo(fictionalAddedQuestionModel('T2', 3, 'GK02'), { at: '2026-12-17T00:01:00.000Z', correct: false }));
    await service.setBookmark(QuestionId.added('T5', 1), true);
    expect(await service.recordedPackCodes()).toEqual(['T2', 'T5']);
  });

  it('recordOf: 1問の履歴（記録が無ければ空）', async () => {
    const { service, records, book } = await setup();
    const q1 = book.questions[0]!;
    await records.addAnswer(answerTo(q1, { at: '2026-12-17T00:00:00.000Z', correct: true }));
    const record = await service.recordOf(q1.id);
    expect(record.attemptCount()).toBe(1);
    expect(record.isLatestCorrect()).toBe(true);
    expect((await service.recordOf(book.questions[2]!.id)).isAnswered()).toBe(false);
  });

  it('回答・問題が変わったら知らせる', async () => {
    const { service, records, questions, book } = await setup();
    const listener = vi.fn();
    const unsubscribe = service.subscribe(listener);
    await records.addAnswer(answerTo(book.questions[0]!, { at: '2026-12-17T00:00:00.000Z' }));
    await questions.deleteTextbook('GK02');
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    await records.addAnswer(answerTo(book.questions[0]!, { at: '2026-12-17T01:00:00.000Z' }));
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('setBookmark: ☆ を付ける・外す（いまの時刻で。外しても残す）。recordOf に出る', async () => {
    const { service, records, book, clock } = await setup();
    const id = book.questions[1]!.id;
    await service.setBookmark(id, true);
    expect((await service.recordOf(id)).isBookmarked()).toBe(true);
    clock.advanceMinutes(5);
    await service.setBookmark(id, false);
    expect((await service.recordOf(id)).isBookmarked()).toBe(false);
    expect((await records.findBookmarks()).map((b) => b.toSnapshot())).toEqual([
      { questionId: id, bookmarked: false, updatedAt: new Date('2026-12-17T03:05:00.000Z') },
    ]);
  });

  it('setUnsure: 答えた後に「自信なし」の印を付ける・外す（いまの時刻で。外しても残す）。間違いノートに出入りする（PR 20）', async () => {
    const { service, records, book, clock } = await setup();
    const question = book.questions[0]!;
    await records.addAnswer(answerTo(question, { at: '2026-12-17T02:00:00.000Z', id: 'a-1', correct: true }));
    expect((await service.notebook()).mistakes).toEqual([]);
    await service.setUnsure('a-1', question.id, true);
    expect((await service.recordOf(question.id)).isUnsure('a-1')).toBe(true);
    expect((await service.notebook()).mistakes.map((e) => e.question.id)).toEqual([question.id]);
    expect((await service.stats()).total.mistakeCount).toBe(1);
    clock.advanceMinutes(5);
    await service.setUnsure('a-1', question.id, false);
    expect((await service.notebook()).mistakes).toEqual([]);
    expect((await records.findAnswerMarks()).map((m) => m.toSnapshot())).toEqual([
      { answerId: 'a-1', questionId: question.id, unsure: false, retracted: false, updatedAt: new Date('2026-12-17T03:05:00.000Z') },
    ]);
  });

  it('notebook: 間違いノートとブックマーク（いまある問題だけ、番号の順）', async () => {
    const { service, records, book } = await setup();
    const [q1, q2, q3] = book.questions;
    await records.addAnswer(answerTo(q3!, { at: '2026-12-16T00:00:00.000Z', correct: false }));
    await records.addAnswer(answerTo(q1!, { at: '2026-12-16T00:00:00.000Z', correct: false }));
    await records.addAnswer(answerTo(q1!, { at: '2026-12-16T01:00:00.000Z', correct: true }));
    await records.addAnswer(answerTo(q1!, { at: '2026-12-16T02:00:00.000Z', correct: true })); // 卒業
    await service.setBookmark(q2!.id, true);
    await service.setBookmark(QuestionId.parse('GK05-0001'), true); // 取り込んでいない問題
    const notebook = await service.notebook();
    expect(notebook.mistakes.map((e) => e.question.id)).toEqual([q3!.id]);
    expect(notebook.bookmarks.map((e) => e.question.id)).toEqual([q2!.id]);
  });

  it('todayGoal: いま取り込んである問題のうち、今日の0時の時点で未回答の数 ÷ 新しい問題を解く日数（今日はじめて答えた数は「済」）', async () => {
    const { service, records, book } = await setup();
    const [q1, q2] = book.questions;
    await records.addAnswer(answerTo(q1!, { at: '2026-12-16T09:00:00+09:00' })); // 昨日
    await records.addAnswer(answerTo(q2!, { at: '2026-12-17T09:00:00+09:00' })); // 今日
    await records.addAnswer(answerTo(fictionalBook('GK05', [1]).questions[0]!, { at: '2026-12-17T09:00:00+09:00' })); // 取り込んでいない
    const today = LocalDate.of(2026, 12, 17);
    expect(await service.todayGoal(LocalDate.of(2026, 12, 18), today)).toEqual({
      kind: 'goal',
      daysLeft: 1,
      remainingAtStartOfDay: 2,
      target: 2,
      done: 1,
    });
    expect(await service.todayGoal(today, today)).toEqual({ kind: 'exam-day' });
  });
});
