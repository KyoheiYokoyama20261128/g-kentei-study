import { describe, expect, it, vi } from 'vitest';
import { InMemoryLearningRecordRepository } from '../../infrastructure/repository/InMemoryLearningRecordRepository';
import { InMemoryQuestionRepository } from '../../infrastructure/repository/InMemoryQuestionRepository';
import { answerTo } from '../../testing/answers';
import { fictionalBook } from '../../testing/questionRepositoryContract';
import { LearningService } from './LearningService';

async function setup() {
  const questions = new InMemoryQuestionRepository();
  const records = new InMemoryLearningRecordRepository();
  const book = fictionalBook('GK02', [1, 2, 3]);
  await questions.saveTextbook(book.textbook, book.questions);
  return { service: new LearningService(questions, records), questions, records, book };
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
});
