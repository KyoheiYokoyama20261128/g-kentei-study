import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { CERTIFICATIONS } from '../../config/certifications';
import { subjectLookup, type MockExam, type MockExamPreset } from '../../domain/exam/MockExam';
import type { MockExamRepository } from '../../domain/exam/MockExamRepository';
import type { LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import { subjectsOf } from '../../domain/question/Certification';
import { ImportedPack } from '../../domain/question/ImportedPack';
import { QuestionId } from '../../domain/question/QuestionId';
import type { QuestionRepository } from '../../domain/question/QuestionRepository';
import { TEXTBOOK_SUBJECT_CODES } from '../../domain/question/SubjectCode';
import { DomainError, ValidationError } from '../../domain/shared/errors';
import { openAppDatabase } from '../../infrastructure/indexeddb/database';
import { IndexedDbLearningRecordRepository } from '../../infrastructure/indexeddb/IndexedDbLearningRecordRepository';
import { IndexedDbMockExamRepository } from '../../infrastructure/indexeddb/IndexedDbMockExamRepository';
import { IndexedDbQuestionRepository } from '../../infrastructure/indexeddb/IndexedDbQuestionRepository';
import { InMemoryLearningRecordRepository } from '../../infrastructure/repository/InMemoryLearningRecordRepository';
import { InMemoryMockExamRepository } from '../../infrastructure/repository/InMemoryMockExamRepository';
import { InMemoryQuestionRepository } from '../../infrastructure/repository/InMemoryQuestionRepository';
import { FixedClock, SequentialIdGenerator } from '../../testing/fakes';
import { FICTIONAL_PACK_ID, fictionalAddedQuestionModel } from '../../testing/fictionalPack';
import { InMemorySettingsStore } from '../../testing/InMemorySettingsStore';
import { fictionalBook } from '../../testing/questionRepositoryContract';
import { SeededRandom } from '../../testing/SeededRandom';
import { SerialExecutor } from '../SerialExecutor';
import type { Settings } from '../settings/SettingsStore';
import { MockExamService } from './MockExamService';

const START = new Date('2026-12-17T03:00:00.000Z');
const PRESET_29: MockExamPreset = { questionCount: 29, timeLimitMs: 20 * 60_000 };
const PRESET_3: MockExamPreset = { questionCount: 3, timeLimitMs: 2 * 60_000 };
const numbers = Array.from({ length: 10 }, (_, i) => i + 1);

interface Repositories {
  questions: QuestionRepository;
  records: LearningRecordRepository;
  exams: MockExamRepository;
}

function inMemory(): Repositories {
  return { questions: new InMemoryQuestionRepository(), records: new InMemoryLearningRecordRepository(), exams: new InMemoryMockExamRepository() };
}

function serviceOf(repos: Repositories, settings: Partial<Settings> = {}) {
  const clock = new FixedClock(START);
  const service = new MockExamService(
    repos.questions,
    repos.records,
    repos.exams,
    new InMemorySettingsStore(settings),
    clock,
    new SequentialIdGenerator('exam'),
    new SeededRandom(7),
    new SerialExecutor(),
  );
  return { service, clock, ...repos };
}

/** 6科目すべて（1〜10）を取り込んだ状態 */
async function setup(settings: Partial<Settings> = {}, repos = inMemory()) {
  for (const subject of TEXTBOOK_SUBJECT_CODES) {
    const book = fictionalBook(subject, numbers);
    await repos.questions.saveTextbook(book.textbook, book.questions);
  }
  return serviceOf(repos, settings);
}

/** いまの問題の正答・誤答の記号 */
async function keyFor(questions: QuestionRepository, exam: MockExam, correct: boolean) {
  const question = (await questions.findById(exam.currentId()))!;
  return correct ? question.correctKey : (['a', 'b', 'c', 'd'] as const).find((k) => k !== question.correctKey)!;
}

describe('MockExamService', () => {
  it('29問を6科目から均等に選んで始め、途中の模試として保存する（選択肢はシャッフルしない設定なら教材の順）', async () => {
    const { service } = await setup({ shuffleChoices: false });
    const exam = await service.start(PRESET_29);
    expect(exam.id).toBe('exam-1');
    expect(exam.questionIds).toHaveLength(29);
    const counts = TEXTBOOK_SUBJECT_CODES.map((s) => exam.questionIds.filter((id) => QuestionId.subjectOf(id) === s).length);
    expect([...counts].sort((a, b) => b - a)).toEqual([5, 5, 5, 5, 5, 4]);
    expect(exam.choiceOrders.every((o) => o.toString() === 'abcd')).toBe(true);
    expect(exam.startedAt).toEqual(START);
    expect((await service.active())?.id).toBe('exam-1');
    expect((await service.current())?.id).toBe('exam-1');
  });

  it('シャッフルの設定なら選択肢の表示の順を始めたときに決める', async () => {
    const { service } = await setup({ shuffleChoices: true });
    const exam = await service.start(PRESET_29);
    expect(exam.choiceOrders.some((o) => o.toString() !== 'abcd')).toBe(true);
    expect((await service.exam(exam.id))?.choiceOrders.map(String)).toEqual(exam.choiceOrders.map(String));
  });

  it('出せる問題が無ければ ValidationError（何も保存しない）。pool は科目ごとの数', async () => {
    const { service, exams } = serviceOf(inMemory());
    await expect(service.start(PRESET_29)).rejects.toBeInstanceOf(ValidationError);
    expect(await exams.findActive()).toBeNull();
    expect(await service.pool()).toEqual([]);
    const { service: withBooks } = await setup();
    expect((await withBooks.pool()).map((p) => p.count)).toEqual([10, 10, 10, 10, 10, 10]);
  });

  it('選ぶ・見直すの印・移動を保存し、移動で離れる問題の表示時間を足す', async () => {
    const { service, clock } = await setup();
    const exam = await service.start(PRESET_29);
    clock.advanceMinutes(1);
    await service.select(exam.id, 'b');
    await service.toggleFlag(exam.id);
    const moved = await service.moveTo(exam.id, 5, 50_000);
    expect(moved.position).toBe(5);
    const saved = (await service.exam(exam.id))!;
    expect(saved.selections[0]).toBe('b');
    expect(saved.flagged[0]).toBe(true);
    expect(saved.timeSpentMs[0]).toBe(50_000);
    expect(saved.updatedAt).toEqual(clock.now());
    const back = await service.moveTo(exam.id, 0, 10_000);
    expect(back.timeSpentMs[5]).toBe(10_000);
    expect(back.currentSelection()).toBe('b');
  });

  it('終了して採点すると、選んだ問題だけを mode: mock の回答として学習記録に入れる（未回答は入れない）', async () => {
    const { service, clock, questions, records } = await setup();
    let exam = await service.start(PRESET_3);
    exam = await service.select(exam.id, await keyFor(questions, exam, true));
    exam = await service.moveTo(exam.id, 1, 30_000);
    exam = await service.select(exam.id, await keyFor(questions, exam, false));
    clock.advanceMinutes(1);
    const finished = await service.finish(exam.id, 20_000);
    expect(finished.isFinished()).toBe(true);
    expect(finished.finishedAt).toEqual(clock.now());
    expect(finished.result()).toMatchObject({ total: 3, correct: 1, wrong: 1, unanswered: 1, usedMs: 60_000 });
    const answers = await records.findAnswers();
    expect(answers.map((a) => [a.id, a.mode, a.sessionId, a.isCorrect, a.elapsedMs])).toEqual([
      ['exam-1:1', 'mock', 'exam-1', true, 30_000],
      ['exam-1:2', 'mock', 'exam-1', false, 20_000],
    ]);
    expect(answers.every((a) => a.answeredAt.getTime() === clock.now().getTime())).toBe(true);
    expect(await service.active()).toBeNull();
    expect((await service.history()).map((e) => e.id)).toEqual(['exam-1']);
    // もう一度押しても同じ（回答は増えない）
    expect((await service.finish(exam.id, 0)).toSnapshot()).toEqual(finished.toSnapshot());
    expect(await records.findAnswers()).toHaveLength(2);
  });

  it('締め切りを過ぎていれば、開いたとき・操作したときに締め切りの時刻で終わらせる', async () => {
    const { service, clock, questions, records } = await setup();
    let exam = await service.start(PRESET_3);
    exam = await service.select(exam.id, await keyFor(questions, exam, true));
    clock.advanceMinutes(30);
    // ホーム・準備の画面: 途中の模試は無い（終わらせた）
    expect(await service.active()).toBeNull();
    const finished = (await service.exam(exam.id))!;
    expect(finished.finishedAt).toEqual(new Date(START.getTime() + PRESET_3.timeLimitMs));
    expect(finished.result().correct).toBe(1);
    expect(await records.findAnswers()).toHaveLength(1);

    // 模試の画面: 読むだけ（締め切りを過ぎた途中の模試のまま）。finish で締め切りの時刻で終わる
    const second = await service.start(PRESET_3);
    clock.advanceMinutes(5);
    expect((await service.current())?.isTimeUp(clock.now())).toBe(true);
    expect((await service.finish(second.id, 5_000)).finishedAt).toEqual(new Date(second.startedAt.getTime() + PRESET_3.timeLimitMs));

    // 操作: 操作せずに終わらせた模試を返す
    const third = await service.start(PRESET_3);
    clock.advanceMinutes(5);
    const afterSelect = await service.select(third.id, 'a');
    expect(afterSelect.isFinished()).toBe(true);
    expect(afterSelect.selections[0]).toBeNull();
    expect((await service.history()).map((e) => e.id)).toEqual([third.id, second.id, exam.id]);
    // 得点の推移は終わった順（古い順）
    expect((await service.trend()).points.map((p) => p.examId)).toEqual([exam.id, second.id, third.id]);
  });

  it('途中の模試があるときに始めると、前の模試を終わらせて採点する', async () => {
    const { service, clock, questions, records } = await setup();
    const first = await service.start(PRESET_3);
    await service.select(first.id, await keyFor(questions, first, false));
    clock.advanceMinutes(1);
    const second = await service.start(PRESET_3);
    expect((await service.exam(first.id))?.isFinished()).toBe(true);
    expect((await service.exam(first.id))?.finishedAt).toEqual(clock.now());
    expect((await records.findAnswers()).map((a) => a.sessionId)).toEqual([first.id]);
    expect((await service.active())?.id).toBe(second.id);
  });

  it('終わった模試の操作・無い模試は DomainError', async () => {
    const { service } = await setup();
    const exam = await service.start(PRESET_3);
    await service.finish(exam.id, 0);
    await expect(service.select(exam.id, 'a')).rejects.toBeInstanceOf(DomainError);
    await expect(service.toggleFlag(exam.id)).rejects.toBeInstanceOf(DomainError);
    await expect(service.moveTo(exam.id, 1, 0)).rejects.toBeInstanceOf(DomainError);
    await expect(service.finish('nothing', 0)).rejects.toBeInstanceOf(DomainError);
  });

  it('取り込みを消した科目の問題は採点できないので未回答と同じにし、回答も入れない', async () => {
    const { service, questions, records } = await setup();
    let exam = await service.start(PRESET_29);
    const subject = QuestionId.subjectOf(exam.currentId())!;
    exam = await service.select(exam.id, await keyFor(questions, exam, true));
    await questions.deleteTextbook(subject);
    const finished = await service.finish(exam.id, 0);
    expect(finished.outcomes![0]).toBe('unanswered');
    expect(finished.result().unanswered).toBe(29);
    expect(await records.findAnswers()).toEqual([]);
  });

  it('終わらせる保存が途中で失敗しても、やり直すと回答は2重にならない', async () => {
    const repos = inMemory();
    const { service, questions, records, exams } = await setup({}, repos);
    let exam = await service.start(PRESET_3);
    exam = await service.select(exam.id, await keyFor(questions, exam, true));
    const save = vi.spyOn(exams, 'save').mockRejectedValueOnce(new Error('保存できません'));
    await expect(service.finish(exam.id, 0)).rejects.toThrow();
    expect(await records.findAnswers()).toHaveLength(1);
    expect((await service.exam(exam.id))?.isFinished()).toBe(false);
    save.mockRestore();
    await service.finish(exam.id, 0);
    expect(await records.findAnswers()).toHaveLength(1);
    expect((await service.exam(exam.id))?.isFinished()).toBe(true);
  });

  it('模試・問題が変わったら知らせ、購読をやめたら知らせない', async () => {
    const { service, questions } = await setup();
    const listener = vi.fn();
    const unsubscribe = service.subscribe(listener);
    const exam = await service.start(PRESET_3);
    expect(listener).toHaveBeenCalledTimes(1);
    await questions.deleteTextbook('GK06');
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    await service.select(exam.id, 'a');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('IndexedDB でも、開き直して続きから・終了して採点できる', async () => {
    const factory = new IDBFactory();
    const repositories = (): Repositories => {
      const db = openAppDatabase(factory);
      return { questions: new IndexedDbQuestionRepository(db), records: new IndexedDbLearningRecordRepository(db), exams: new IndexedDbMockExamRepository(db) };
    };
    const { service: first, questions } = await setup({}, repositories());
    let exam = await first.start(PRESET_3);
    exam = await first.select(exam.id, await keyFor(questions, exam, true));
    await first.toggleFlag(exam.id);

    const second = serviceOf(repositories());
    const resumed = (await second.service.current())!;
    expect(resumed.toSnapshot()).toEqual((await first.exam(exam.id))!.toSnapshot());
    const finished = await second.service.finish(resumed.id, 0);
    expect(finished.result()).toMatchObject({ total: 3, correct: 1, unanswered: 2 });
    expect((await second.records.findAnswers()).map((a) => a.id)).toEqual([`${exam.id}:1`]);
  });
});

describe('情報セキュリティマネジメント試験の模試（PR 35）', () => {
  it('追加した問題から出し、科目ごとの得点・推移の科目は問題から探す', async () => {
    const repos = inMemory();
    const { pack, questions } = fictionalSgPack(12);
    await repos.questions.savePack(pack, questions);
    const { rule } = CERTIFICATIONS.sg.mockExam;
    const service = new MockExamService(
      repos.questions, repos.records, repos.exams, new InMemorySettingsStore(), new FixedClock(START), new SequentialIdGenerator('exam'), new SeededRandom(7), new SerialExecutor(), rule,
    );
    expect(await service.pool()).toHaveLength(6);
    const exam = await service.start({ questionCount: 12, timeLimitMs: 60_000 });
    const finished = await service.finish(exam.id, 0);
    const lookup = subjectLookup(await service.questionsOf(finished.questionIds));
    expect(finished.result(lookup).bySubject.map((s) => [s.subject, s.total])).toEqual([['SG01', 2], ['SG02', 2], ['SG03', 2], ['SG04', 2], ['SG05', 2], ['SG06', 2]]);
    expect((await service.trend()).bySubject).toHaveLength(6);
    // 問題を消した後は、科目が分からないので科目ごとの得点に入れない（合計はそのまま）
    await repos.questions.deletePack(pack.packId);
    expect((await service.trend()).bySubject).toEqual([]);
    expect(finished.result(subjectLookup(new Map())).total).toBe(12);
  });
});

function fictionalSgPack(count: number) {
  const subjects = subjectsOf('sg');
  const questions = Array.from({ length: count }, (_, i) => fictionalAddedQuestionModel('S1', i + 1, subjects[i % subjects.length]!));
  const pack = ImportedPack.create({ packId: FICTIONAL_PACK_ID, code: 'S1', title: '架空のファイル S1', questionCount: count, problemCount: 0, importedAt: START });
  return { pack, questions };
}
