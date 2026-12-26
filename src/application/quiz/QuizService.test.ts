import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { FINISHED_SESSIONS_KEEP } from '../../config/quiz';
import { SEARCH_QUIZ_LIMIT } from '../../config/search';
import { Bookmark } from '../../domain/learning/Bookmark';
import type { LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import { IntervalReviewPolicy } from '../../domain/learning/ReviewPolicy';
import { QuestionId } from '../../domain/question/QuestionId';
import type { QuestionRepository } from '../../domain/question/QuestionRepository';
import { shortQuizCriteria } from '../../domain/quiz/QuizCriteria';
import type { QuizSessionRepository } from '../../domain/quiz/QuizSessionRepository';
import { DomainError, ValidationError } from '../../domain/shared/errors';
import { LocalDate } from '../../domain/shared/LocalDate';
import { openAppDatabase } from '../../infrastructure/indexeddb/database';
import { IndexedDbLearningRecordRepository } from '../../infrastructure/indexeddb/IndexedDbLearningRecordRepository';
import { IndexedDbQuestionRepository } from '../../infrastructure/indexeddb/IndexedDbQuestionRepository';
import { IndexedDbQuizSessionRepository } from '../../infrastructure/indexeddb/IndexedDbQuizSessionRepository';
import { InMemoryLearningRecordRepository } from '../../infrastructure/repository/InMemoryLearningRecordRepository';
import { InMemoryQuestionRepository } from '../../infrastructure/repository/InMemoryQuestionRepository';
import { InMemoryQuizSessionRepository } from '../../infrastructure/repository/InMemoryQuizSessionRepository';
import { FixedClock, SequentialIdGenerator } from '../../testing/fakes';
import { InMemorySettingsStore } from '../../testing/InMemorySettingsStore';
import { fictionalBook } from '../../testing/questionRepositoryContract';
import { testCriteria } from '../../testing/quizSessions';
import { SeededRandom } from '../../testing/SeededRandom';
import { SerialExecutor } from '../SerialExecutor';
import type { Settings } from '../settings/SettingsStore';
import { QuizService } from './QuizService';

const START = new Date('2026-12-17T03:00:00.000Z');

interface Repositories {
  questions: QuestionRepository;
  records: LearningRecordRepository;
  sessions: QuizSessionRepository;
}

function inMemory(): Repositories {
  return { questions: new InMemoryQuestionRepository(), records: new InMemoryLearningRecordRepository(), sessions: new InMemoryQuizSessionRepository() };
}

function serviceOf(repos: Repositories, settings: Partial<Settings> = {}, clock = new FixedClock(START), idPrefix = 'id') {
  const service = new QuizService(
    repos.questions,
    repos.records,
    repos.sessions,
    new InMemorySettingsStore(settings),
    clock,
    new SequentialIdGenerator(idPrefix),
    new SeededRandom(11),
    new SerialExecutor(),
    new IntervalReviewPolicy([1, 3, 7, 14, 30]),
  );
  return { service, clock, ...repos };
}

/** GK01 の 1〜5 と GK02 の 1〜3 を取り込んだ状態 */
async function setup(settings: Partial<Settings> = {}) {
  const repos = inMemory();
  for (const book of [fictionalBook('GK01', [1, 2, 3, 4, 5]), fictionalBook('GK02', [1, 2, 3])]) {
    await repos.questions.saveTextbook(book.textbook, book.questions);
  }
  return serviceOf(repos, settings);
}

const correctKeyOf = async (repos: { questions: QuestionRepository }, id: string) =>
  (await repos.questions.findById(id as never))!.correctKey;

describe('QuizService.start', () => {
  it('条件で選び、順番どおりに先頭から。選択肢の表示の順は設定がシャッフルなら並べ替える', async () => {
    const { service, sessions } = await setup();
    const session = await service.start(testCriteria({ subjects: ['GK01'], limit: 3 }));
    expect(session.questionIds).toEqual(['GK01-0001', 'GK01-0002', 'GK01-0003']);
    expect(session.choiceOrders.some((o) => !o.isIdentity())).toBe(true);
    expect(session.startedAt).toEqual(START);
    expect((await sessions.findActive())?.toSnapshot()).toEqual(session.toSnapshot());
  });

  it('対象が間違いノート・ブックマークなら、その問題だけ（☆ はブックマークのストアから）', async () => {
    const repos = await setup();
    const { service, records } = repos;
    const first = await service.start(testCriteria({ subjects: ['GK02'] }));
    const correct = await correctKeyOf(repos, 'GK02-0001');
    await service.answer(first.id, (['a', 'b', 'c', 'd'] as const).find((k) => k !== correct)!, 1000);
    await records.saveBookmark(Bookmark.create(QuestionId.parse('GK01-0004'), true, START));
    expect(await service.countMatching(testCriteria({ status: 'mistakes' }))).toBe(1);
    expect((await service.start(testCriteria({ status: 'mistakes' }))).questionIds).toEqual(['GK02-0001']);
    expect((await service.start(testCriteria({ status: 'bookmarked' }))).questionIds).toEqual(['GK01-0004']);
  });

  it('対象が復習の日が来た問題なら、時計の端末ローカルの今日で決める（間違えた翌日から）', async () => {
    const repos = await setup();
    const { service, clock } = repos;
    const first = await service.start(testCriteria({ subjects: ['GK02'] }));
    const correct = await correctKeyOf(repos, 'GK02-0001');
    await service.answer(first.id, (['a', 'b', 'c', 'd'] as const).find((k) => k !== correct)!, 1000);
    // START は日本時間 12/17 12:00。同じ日のうちはまだ来ていない
    expect(await service.countMatching(testCriteria({ status: 'due' }))).toBe(0);
    await expect(service.start(testCriteria({ status: 'due' }))).rejects.toBeInstanceOf(ValidationError);
    // 日本時間 12/18 0:00（UTC ではまだ 12/17）に来る
    clock.set(new Date('2026-12-17T15:00:00.000Z'));
    expect(await service.countMatching(testCriteria({ status: 'due' }))).toBe(1);
    expect((await service.start(testCriteria({ status: 'due' }))).questionIds).toEqual(['GK02-0001']);
  });

  it('試験日があれば、試験日以降になる復習を仕上げの期間に早める（設定の試験日で決める。PR 28）', async () => {
    // 日本時間 12/10 に間違え、予定日の 12/11・12/14・12/21 に正解 → もとの予定日は 1/4（試験日）。
    // 仕上げの期間は 12/25〜1/3 で、GK02-0001 はその6日目の 12/30 に来る
    const repos = await setup({ examDate: LocalDate.of(2027, 1, 4) });
    const { service, clock } = repos;
    const correct = await correctKeyOf(repos, 'GK02-0001');
    clock.set(new Date('2026-12-10T03:00:00.000Z'));
    const first = await service.start(testCriteria({ subjects: ['GK02'], limit: 1 }));
    await service.answer(first.id, (['a', 'b', 'c', 'd'] as const).find((k) => k !== correct)!, 1000);
    for (const day of ['11', '14', '21']) {
      clock.set(new Date(`2026-12-${day}T03:00:00.000Z`));
      const review = await service.start(testCriteria({ status: 'due' }));
      await service.answer(review.id, correct, 1000);
    }
    clock.set(new Date('2026-12-29T03:00:00.000Z'));
    expect(await service.countMatching(testCriteria({ status: 'due' }))).toBe(0);
    clock.set(new Date('2026-12-30T03:00:00.000Z'));
    expect(await service.countMatching(testCriteria({ status: 'due' }))).toBe(1);
  });

  it('今日のメニュー: 復習の日が来た問題を先に、続けて未回答を順番どおり', async () => {
    const repos = await setup();
    const { service, clock } = repos;
    const correct = await correctKeyOf(repos, 'GK02-0002');
    const first = await service.start(testCriteria({ subjects: ['GK02'], status: 'unanswered', limit: 2 }));
    await service.answer(first.id, await correctKeyOf(repos, 'GK02-0001'), 1000); // GK02-0001 は正解
    await service.next(first.id);
    await service.answer(first.id, (['a', 'b', 'c', 'd'] as const).find((k) => k !== correct)!, 1000); // GK02-0002 を間違える
    clock.set(new Date('2026-12-18T03:00:00.000Z'));
    const menu = await service.start(testCriteria({ status: 'today', limit: 3 }));
    expect(menu.questionIds).toEqual(['GK02-0002', 'GK01-0001', 'GK01-0002']);
  });

  it('5分だけ解く（PR 31）: 5分で区切って始め、時間が来たら終わって記録が残る。やり直しは区切らない', async () => {
    const repos = await setup();
    const { service, clock, records } = repos;
    const session = await service.start(shortQuizCriteria(30));
    expect(session.timeBox).toEqual({ limitMs: 300_000, spentMs: 0 });
    expect(session.questionIds).toHaveLength(8);
    const correct = await correctKeyOf(repos, session.currentId());
    const wrong = (['a', 'b', 'c', 'd'] as const).find((k) => k !== correct)!;
    await service.answer(session.id, wrong, 1000);
    for (const minute of [2, 4]) {
      clock.set(new Date(START.getTime() + minute * 60_000));
      if (minute === 2) await service.next(session.id);
      else await service.skip(session.id);
    }
    clock.set(new Date(START.getTime() + 6 * 60_000));
    const finished = await service.skip(session.id);
    expect(finished.isFinished()).toBe(true);
    expect(finished.questionIds).toHaveLength(3);
    expect(await service.activeSession()).toBeNull();
    expect(await records.findAnswers()).toHaveLength(1);
    expect((await service.retry(session.id, 'wrong')).timeBox).toBeNull();
    expect((await service.start(testCriteria())).timeBox).toBeNull();
  });

  it('押し間違いを取り消すと、記録に数えず答え直せる。回答の保存は残り、「自信なし」の印は変えない（PR 32）', async () => {
    const repos = await setup();
    const { service, records } = repos;
    const session = await service.start(testCriteria({ subjects: ['GK02'], limit: 1 }));
    const correct = await correctKeyOf(repos, 'GK02-0001');
    await service.answer(session.id, (['a', 'b', 'c', 'd'] as const).find((k) => k !== correct)!, 1000, true);
    expect(await service.countMatching(testCriteria({ status: 'mistakes' }))).toBe(1);

    const retracted = await service.retract(session.id);
    expect(retracted.currentResult()).toBeNull();
    expect((await service.activeSession())?.currentResult()).toBeNull();
    expect(await records.findAnswers()).toEqual([]);
    expect((await records.findAnswerMarks()).map((m) => [m.unsure, m.retracted])).toEqual([[true, true]]);
    expect(await service.countMatching(testCriteria({ status: 'unanswered', subjects: ['GK02'] }))).toBe(3);

    await service.answer(session.id, correct, 1000);
    expect((await records.findAnswers()).map((a) => a.isCorrect)).toEqual([true]);
    expect(await service.countMatching(testCriteria({ status: 'mistakes' }))).toBe(0);
    await service.next(session.id);
    await expect(service.retract(session.id)).rejects.toThrow(DomainError);
    expect(await records.findAnswers()).toHaveLength(1);
  });

  it('「自信なし」を押して答えると、回答の次に印も保存し、正解でも間違いノート・復習の対象になる（PR 20）', async () => {
    const repos = await setup();
    const { service, records } = repos;
    const session = await service.start(testCriteria({ subjects: ['GK02'], limit: 2 }));
    const answered = await service.answer(session.id, await correctKeyOf(repos, 'GK02-0001'), 1000, true);
    const result = answered.currentResult();
    expect(result?.kind === 'answered' && result.isCorrect).toBe(true);
    const marks = (await records.findAnswerMarks()).map((m) => m.toSnapshot());
    expect(marks).toEqual([{ answerId: result?.kind === 'answered' ? result.answerId : '', questionId: 'GK02-0001', unsure: true, retracted: false, updatedAt: START }]);
    await service.next(session.id);
    await service.answer(session.id, await correctKeyOf(repos, 'GK02-0002'), 1000); // 押さなければ印は保存しない
    expect(await records.findAnswerMarks()).toHaveLength(1);
    expect(await service.countMatching(testCriteria({ status: 'mistakes' }))).toBe(1);
  });

  it('設定がシャッフルなしなら、選択肢は教材の順', async () => {
    const { service } = await setup({ shuffleChoices: false });
    const session = await service.start(testCriteria({ order: 'shuffled' }));
    expect(session.questionIds).toHaveLength(8);
    expect(session.choiceOrders.every((o) => o.isIdentity())).toBe(true);
  });

  it('条件に合う問題が無ければ ValidationError で、何も保存しない', async () => {
    const { service, sessions } = await setup();
    await expect(service.start(testCriteria({ subjects: ['GK06'] }))).rejects.toBeInstanceOf(ValidationError);
    expect(await sessions.findActive()).toBeNull();
    expect(await service.countMatching(testCriteria({ subjects: ['GK06'] }))).toBe(0);
  });

  it('新しく始めたら、前の途中の演習は終わったものにする（答えた分の回答は残る）', async () => {
    const { service, records, clock } = await setup();
    const first = await service.start(testCriteria({ limit: 2 }));
    await service.answer(first.id, 'a', 1000);
    clock.advanceMinutes(5);
    const second = await service.start(testCriteria({ subjects: ['GK02'] }));
    expect((await service.activeSession())?.id).toBe(second.id);
    expect((await service.session(first.id))?.finishedAt).toEqual(clock.now());
    expect(await records.findAnswers()).toHaveLength(1);
  });

  it('終わった演習は新しい順に決まった数だけ残す', async () => {
    const { service, sessions } = await setup();
    const prune = vi.spyOn(sessions, 'prune');
    await service.start(testCriteria());
    expect(prune).toHaveBeenCalledWith(FINISHED_SESSIONS_KEEP);
  });
});

describe('QuizService.answer / next / skip', () => {
  it('答える → 回答を記録し、セッションに結果を入れる（位置はそのまま） → 次へで進む', async () => {
    const repos = await setup();
    const { service, records, clock } = repos;
    const session = await service.start(testCriteria({ subjects: ['GK02'] }));
    clock.advanceMinutes(1);
    const key = await correctKeyOf(repos, 'GK02-0001');
    const answered = await service.answer(session.id, key, 41_250);
    expect(answered.position).toBe(0);
    expect(answered.currentResult()).toMatchObject({ kind: 'answered', chosenKey: key, isCorrect: true });

    const [answer] = await records.findAnswers();
    expect(answer!.toSnapshot()).toMatchObject({ questionId: 'GK02-0001', chosenKey: key, isCorrect: true, elapsedMs: 41_250, mode: 'practice', sessionId: session.id });
    expect(answer!.answeredAt).toEqual(clock.now());
    expect(answered.currentResult()).toMatchObject({ answerId: answer!.id });

    const moved = await service.next(session.id);
    expect(moved.currentId()).toBe('GK02-0002');
    expect((await service.activeSession())?.position).toBe(1);
  });

  it('答えは変えられない（2回目は DomainError で、回答も増えない）。答えずに次へは進めない', async () => {
    const { service, records } = await setup();
    const session = await service.start(testCriteria({ limit: 2 }));
    await expect(service.next(session.id)).rejects.toBeInstanceOf(DomainError);
    await service.answer(session.id, 'b', 1000);
    await expect(service.answer(session.id, 'c', 1000)).rejects.toBeInstanceOf(DomainError);
    expect(await records.findAnswers()).toHaveLength(1);
  });

  it('とばすと記録せずに次へ。最後まで進むと終わり、途中の演習は無くなる', async () => {
    const { service, records } = await setup();
    const session = await service.start(testCriteria({ limit: 2 }));
    await service.skip(session.id);
    await service.answer(session.id, 'a', 1000);
    const finished = await service.next(session.id);
    expect(finished.isFinished()).toBe(true);
    expect(finished.progress()).toMatchObject({ total: 2, answered: 1, skipped: 1 });
    expect(await records.findAnswers()).toHaveLength(1);
    expect(await service.activeSession()).toBeNull();
    await expect(service.answer(session.id, 'a', 1000)).rejects.toBeInstanceOf(DomainError);
  });

  it('問題が見つからない位置（取り込みを消した科目）は、進むときにとばす', async () => {
    const { service, questions } = await setup();
    const session = await service.start(testCriteria({ order: 'sequential' }));
    expect(session.questionIds.slice(4, 6)).toEqual(['GK01-0005', 'GK02-0001']);
    for (let i = 0; i < 4; i++) await service.skip(session.id);
    await questions.deleteTextbook('GK02');
    await service.answer(session.id, 'a', 1000);
    const finished = await service.next(session.id);
    expect(finished.isFinished()).toBe(true);
    expect(finished.skippedIds()).toHaveLength(7);
  });

  it('問題が無い位置で答えようとしたら DomainError（回答は保存しない）。演習が無ければ DomainError', async () => {
    const { service, questions, records } = await setup();
    const session = await service.start(testCriteria({ subjects: ['GK02'] }));
    await questions.deleteTextbook('GK02');
    await expect(service.answer(session.id, 'a', 1000)).rejects.toBeInstanceOf(DomainError);
    expect(await records.findAnswers()).toEqual([]);
    await expect(service.next('nothing')).rejects.toBeInstanceOf(DomainError);
  });

  it('回答を先に保存する（セッションの保存に失敗しても回答は残り、再開すると同じ問題が答える前の状態で出る）', async () => {
    const { service, sessions, records } = await setup();
    const session = await service.start(testCriteria({ limit: 2 }));
    vi.spyOn(sessions, 'save').mockRejectedValueOnce(new Error('保存できません'));
    await expect(service.answer(session.id, 'a', 1000)).rejects.toThrow('保存できません');
    expect(await records.findAnswers()).toHaveLength(1);
    const resumed = await service.activeSession();
    expect(resumed?.position).toBe(0);
    expect(resumed?.currentResult()).toBeNull();
  });

  it('答える・進むたびに購読者に知らせる', async () => {
    const { service } = await setup();
    const session = await service.start(testCriteria({ limit: 2 }));
    const listener = vi.fn();
    const unsubscribe = service.subscribe(listener);
    await service.answer(session.id, 'a', 1000);
    expect(listener).toHaveBeenCalled();
    const calls = listener.mock.calls.length;
    unsubscribe();
    await service.next(session.id);
    expect(listener).toHaveBeenCalledTimes(calls);
  });
});

describe('QuizService.retry', () => {
  it('間違えた問題・とばした問題だけを元の順で。やり直しの元を持ち、元の演習は終わったまま', async () => {
    const repos = await setup();
    const { service } = repos;
    const session = await service.start(testCriteria({ subjects: ['GK01'] }));
    // 1: 不正解・2: とばす・3: 正解・4: 不正解・5: とばす
    for (const [n, act] of [[1, 'wrong'], [2, 'skip'], [3, 'right'], [4, 'wrong'], [5, 'skip']] as const) {
      const id = `GK01-000${n}`;
      const correct = await correctKeyOf(repos, id);
      if (act === 'skip') await service.skip(session.id);
      else {
        await service.answer(session.id, act === 'right' ? correct : correct === 'a' ? 'b' : 'a', 1000);
        await service.next(session.id);
      }
    }
    const finished = (await service.session(session.id))!;
    expect(finished.isFinished()).toBe(true);

    const wrong = await service.retry(session.id, 'wrong');
    expect(wrong.questionIds).toEqual(['GK01-0001', 'GK01-0004']);
    expect(wrong.retryOf).toEqual({ sessionId: session.id, which: 'wrong' });
    expect((await service.activeSession())?.id).toBe(wrong.id);

    const skipped = await service.retry(session.id, 'skipped');
    expect(skipped.questionIds).toEqual(['GK01-0002', 'GK01-0005']);
    expect((await service.session(wrong.id))?.isFinished()).toBe(true);
  });

  it('問題が無ければ ValidationError（取り込みを消した科目の問題は除く）', async () => {
    const { service, questions } = await setup();
    const session = await service.start(testCriteria({ subjects: ['GK02'], limit: 1 }));
    await service.skip(session.id);
    await expect(service.retry(session.id, 'wrong')).rejects.toBeInstanceOf(ValidationError);
    await questions.deleteTextbook('GK02');
    await expect(service.retry(session.id, 'skipped')).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('始める → 答える → 次へ → 閉じて再開（IndexedDB）', () => {
  function indexedDbRepositories(factory: IDBFactory): Repositories {
    const db = openAppDatabase(factory);
    return {
      questions: new IndexedDbQuestionRepository(db),
      records: new IndexedDbLearningRecordRepository(db),
      sessions: new IndexedDbQuizSessionRepository(db),
    };
  }

  it('閉じて開き直しても、同じ問題・同じ選択肢の順・答えた結果から続けられる', async () => {
    const factory = new IDBFactory();
    const first = indexedDbRepositories(factory);
    const book = fictionalBook('GK03', [1, 2, 3]);
    await first.questions.saveTextbook(book.textbook, book.questions);
    const before = serviceOf(first, { shuffleChoices: true });

    const started = await before.service.start(testCriteria({ order: 'shuffled' }));
    const firstId = started.currentId();
    await before.service.answer(started.id, await correctKeyOf(first, firstId), 30_000);
    await before.service.next(started.id);
    before.clock.advanceMinutes(1);
    const secondId = (await before.service.activeSession())!.currentId();
    await before.service.answer(started.id, 'a', 20_000);
    const closedAt = await before.service.activeSession();

    // アプリを閉じて開き直す（同じ端末の IndexedDB を新しい接続・新しいサービスで読む）
    const reopened = serviceOf(indexedDbRepositories(factory), {}, new FixedClock(new Date('2026-12-18T00:00:00.000Z')), 'after');
    const resumed = await reopened.service.activeSession();
    expect(resumed).not.toBeNull();
    expect(resumed!.toSnapshot()).toEqual(closedAt!.toSnapshot());
    expect(resumed!.currentId()).toBe(secondId);
    expect(resumed!.currentResult()?.kind).toBe('answered'); // 答えた後（解説の状態）で再開
    expect(resumed!.choiceOrders.map(String)).toEqual(started.choiceOrders.map(String));
    expect(resumed!.results[0]).toMatchObject({ kind: 'answered', isCorrect: true });

    // 続きから: 次へ → 最後の問題に答えて終わる。回答は3件とも残る
    const third = await reopened.service.next(started.id);
    expect(third.position).toBe(2);
    await reopened.service.answer(started.id, 'b', 10_000);
    const finished = await reopened.service.next(started.id);
    expect(finished.isFinished()).toBe(true);
    expect(await reopened.service.activeSession()).toBeNull();
    const answers = await reopened.records.findAnswers();
    expect(answers.map((a) => a.sessionId)).toEqual([started.id, started.id, started.id]);
    expect(answers.map((a) => a.questionId)).toEqual(finished.questionIds);
  });
});

describe('QuizService の検索（PR 24）', () => {
  it('search は端末の中の問題を探し、語が短ければ空', async () => {
    const { service } = await setup();
    expect((await service.search('みかん法2')).map((hit) => hit.question.id)).toEqual(['GK01-0002', 'GK02-0002']);
    expect(await service.search('み')).toEqual([]);
  });

  it('startSearch は当たった問題を ID の順に始める（途中の演習は終わりにする）。条件は「検索」だけで語は持たない', async () => {
    const { service, sessions } = await setup();
    const previous = await service.start(testCriteria({ subjects: ['GK01'] }));
    const session = await service.startSearch('みかん法2');
    expect(session.questionIds).toEqual(['GK01-0002', 'GK02-0002']);
    expect(session.criteria).toMatchObject({ status: 'search', order: 'sequential', limit: 2, subjects: [] });
    expect(JSON.stringify(session.toSnapshot())).not.toContain('みかん');
    expect((await sessions.findById(previous.id))?.isFinished()).toBe(true);
    await expect(service.startSearch('当たらない語')).rejects.toBeInstanceOf(ValidationError);
  });

  it('当たった問題が多ければ先頭から SEARCH_QUIZ_LIMIT 問まで', async () => {
    const repos = inMemory();
    const book = fictionalBook('GK03', Array.from({ length: SEARCH_QUIZ_LIMIT + 5 }, (_, i) => i + 1));
    await repos.questions.saveTextbook(book.textbook, book.questions);
    const { service } = serviceOf(repos);
    expect(await service.search('みかん法')).toHaveLength(SEARCH_QUIZ_LIMIT + 5);
    const session = await service.startSearch('みかん法');
    expect(session.questionIds).toHaveLength(SEARCH_QUIZ_LIMIT);
    expect(session.questionIds[0]).toBe('GK03-0001');
  });
});
