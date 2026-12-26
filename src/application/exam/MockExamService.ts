import { MOCK_EXAM_TREND_POINTS, MOCK_EXAM_TREND_RECENT } from '../../config/mockExam';
import { MockExam, subjectLookup, type MockExamPreset } from '../../domain/exam/MockExam';
import type { MockExamRepository } from '../../domain/exam/MockExamRepository';
import { mockExamTrend, type MockExamTrend } from '../../domain/exam/MockExamTrend';
import { mockExamPool, selectForMockExam, type MockExamRule } from '../../domain/exam/selectForMockExam';
import type { LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import type { ChoiceKey } from '../../domain/question/ChoiceKey';
import { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import type { Question } from '../../domain/question/Question';
import type { QuestionId } from '../../domain/question/QuestionId';
import type { QuestionRepository } from '../../domain/question/QuestionRepository';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import type { Clock } from '../../domain/shared/Clock';
import { DomainError, ValidationError } from '../../domain/shared/errors';
import type { IdGenerator } from '../../domain/shared/IdGenerator';
import type { Random } from '../../domain/shared/Random';
import type { SerialExecutor } from '../SerialExecutor';
import type { SettingsStore } from '../settings/SettingsStore';

/**
 * 模試（始める → 選ぶ・移る・見直すの印 → 終了して採点。design.md 2.8）。取得 → ドメインの操作 → 保存の段取りだけを書く。
 * 時計は止めないので、どの操作でも締め切りを過ぎていれば締め切りの時刻で終わらせる（閉じている間に過ぎたときも）。
 * 終わらせるときは、回答を先に学習記録へ入れ、次に模試を保存する（間で閉じても、次に開いたときに同じ ID の回答で入れ直す）
 */
export class MockExamService {
  constructor(
    private readonly questions: QuestionRepository,
    private readonly records: LearningRecordRepository,
    private readonly exams: MockExamRepository,
    private readonly settings: SettingsStore,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly random: Random,
    private readonly serial: SerialExecutor,
    /** 問題の選び方（資格ごと。省けば G検定の、教材の PDF から6科目均等） */
    private readonly rule?: MockExamRule,
  ) {}

  /** 模試に出せる問題の数（科目ごと。準備の画面で、取り込んでいない科目・問題が無いことを知らせる） */
  async pool(): Promise<{ readonly subject: SubjectCode; readonly count: number }[]> {
    return mockExamPool(await this.questions.findAll(), this.rule);
  }

  /**
   * 選んで始める。選択肢の表示の順は設定（シャッフル）で決めて保存する。
   * 途中の模試があれば終わらせて採点する（選んだ分は回答として記録する）。出せる問題が無ければ ValidationError
   */
  start(preset: MockExamPreset): Promise<MockExam> {
    return this.serial.run(async () => {
      const questionIds = selectForMockExam(await this.questions.findAll(), preset, this.random, this.rule);
      if (questionIds.length === 0) throw new ValidationError('questionIds', '模試に出せる問題がありません');
      const now = this.clock.now();
      const previous = await this.exams.findActive();
      if (previous !== null) await this.finishAndRecord(previous, now, 0);
      const shuffle = this.settings.get().shuffleChoices;
      const exam = MockExam.start({
        id: this.ids.generate(),
        preset,
        questionIds,
        choiceOrders: questionIds.map(() => (shuffle ? ChoiceOrder.shuffled(this.random) : ChoiceOrder.identity())),
        now,
      });
      await this.exams.save(exam);
      return exam;
    });
  }

  /**
   * 途中の模試（ホーム・準備の画面の「続きから」）。締め切りを過ぎていれば締め切りで終わらせて null。無ければ null
   */
  active(): Promise<MockExam | null> {
    return this.serial.run(async () => {
      const exam = await this.closeIfTimeUp(await this.exams.findActive());
      return exam === null || exam.isFinished() ? null : exam;
    });
  }

  /**
   * 模試の画面に出す途中の模試（読むだけ。締め切りを過ぎていてもそのまま返し、画面が finish で終わらせて結果へ移る。
   * 読み込みの中で保存すると、その通知での読み直しと行き違うため）。無ければ null
   */
  current(): Promise<MockExam | null> {
    return this.exams.findActive();
  }

  /** 模試（終わったものも。結果の画面） */
  exam(id: string): Promise<MockExam | null> {
    return this.exams.findById(id);
  }

  /** 終わった模試（終わった日時の新しい順。準備の画面の「これまでの結果」） */
  history(): Promise<MockExam[]> {
    return this.exams.findFinished();
  }

  /** 得点の推移（準備の画面。PR 23）。回数は src/config/mockExam.ts */
  async trend(): Promise<MockExamTrend> {
    const exams = await this.exams.findFinished();
    // 追加した問題の科目は ID から分からないので、問題から探す（PR 35）
    const questions = await this.questions.findByIds([...new Set(exams.flatMap((exam) => exam.questionIds))]);
    return mockExamTrend(exams, { pointLimit: MOCK_EXAM_TREND_POINTS, recentCount: MOCK_EXAM_TREND_RECENT, subjectOf: subjectLookup(questions) });
  }

  /** 見つかった問題だけ（模試の画面・結果の画面） */
  questionsOf(ids: readonly QuestionId[]): Promise<Map<QuestionId, Question>> {
    return this.questions.findByIds(ids);
  }

  /** いまの問題の肢を選ぶ（選び直せる）。締め切りを過ぎていれば終わらせた模試を返す */
  select(examId: string, key: ChoiceKey): Promise<MockExam> {
    return this.update(examId, (exam, now) => exam.select(key, now));
  }

  /** いまの問題の「見直す」の印を付ける・外す */
  toggleFlag(examId: string): Promise<MockExam> {
    return this.update(examId, (exam, now) => exam.toggleFlag(now));
  }

  /** ほかの問題へ（前・次・問題の一覧）。離れる問題を表示していた時間（画面で測った分）を足す */
  moveTo(examId: string, index: number, elapsedMs: number): Promise<MockExam> {
    return this.update(examId, (exam, now) => exam.moveTo(index, elapsedMs, now), elapsedMs);
  }

  /** 終了して採点する（終わっていればそのまま）。いまの問題を表示していた時間（画面で測った分）を足す */
  finish(examId: string, elapsedMs: number): Promise<MockExam> {
    return this.serial.run(async () => {
      const exam = await this.openExam(examId);
      if (exam.isFinished()) return exam;
      return this.finishAndRecord(exam, this.clock.now(), elapsedMs);
    });
  }

  /** 模試・問題が変わったら知らせる（別のタブでの変更も）。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void {
    const unsubscribes = [this.exams.subscribe(listener), this.questions.subscribe(listener)];
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  }

  /** 途中の模試を操作する。終わっていれば DomainError。締め切りを過ぎていれば操作せずに終わらせる */
  private update(examId: string, change: (exam: MockExam, now: Date) => MockExam, elapsedMs = 0): Promise<MockExam> {
    return this.serial.run(async () => {
      const exam = await this.openExam(examId);
      if (exam.isFinished()) throw new DomainError('終わった模試です');
      const now = this.clock.now();
      if (exam.isTimeUp(now)) return this.finishAndRecord(exam, now, elapsedMs);
      const changed = change(exam, now);
      await this.exams.save(changed);
      return changed;
    });
  }

  /** 締め切りを過ぎた途中の模試なら終わらせる（serial の中で呼ぶ） */
  private async closeIfTimeUp(exam: MockExam | null): Promise<MockExam | null> {
    if (exam === null || exam.isFinished()) return exam;
    const now = this.clock.now();
    return exam.isTimeUp(now) ? this.finishAndRecord(exam, now, 0) : exam;
  }

  /** 採点して、回答を学習記録に入れてから模試を保存する（serial の中で呼ぶ） */
  private async finishAndRecord(exam: MockExam, now: Date, elapsedMs: number): Promise<MockExam> {
    const questions = await this.questions.findByIds(exam.questionIds);
    const finished = exam.finish(now, elapsedMs, questions);
    await this.records.addAnswers(finished.toAnswers(questions));
    await this.exams.save(finished);
    return finished;
  }

  private async openExam(examId: string): Promise<MockExam> {
    const exam = await this.exams.findById(examId);
    if (exam === null) throw new DomainError('模試が見つかりません');
    return exam;
  }
}
