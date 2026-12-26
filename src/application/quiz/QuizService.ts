import { FINISHED_SESSIONS_KEEP, SHORT_QUIZ_MINUTES } from '../../config/quiz';
import { FINAL_REVIEW_DAYS } from '../../config/studyPlan';
import { SEARCH_MIN_LENGTH, SEARCH_QUIZ_LIMIT } from '../../config/search';
import { Answer } from '../../domain/learning/Answer';
import { AnswerMark, latestMarks } from '../../domain/learning/AnswerMark';
import type { LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import { LearningRecords } from '../../domain/learning/LearningRecords';
import { reviewContextFor, type ReviewContext, type ReviewPolicy } from '../../domain/learning/ReviewPolicy';
import type { ChoiceKey } from '../../domain/question/ChoiceKey';
import { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import type { Question } from '../../domain/question/Question';
import type { QuestionId } from '../../domain/question/QuestionId';
import type { QuestionRepository } from '../../domain/question/QuestionRepository';
import { searchQuestions, type SearchHit } from '../../domain/question/QuestionSearch';
import { countMatching, selectQuestions } from '../../domain/quiz/QuestionSelector';
import { searchCriteria, type QuizCriteria } from '../../domain/quiz/QuizCriteria';
import { QuizSession, type RetryOrigin } from '../../domain/quiz/QuizSession';
import type { QuizSessionRepository } from '../../domain/quiz/QuizSessionRepository';
import type { Clock } from '../../domain/shared/Clock';
import { DomainError, ValidationError } from '../../domain/shared/errors';
import type { IdGenerator } from '../../domain/shared/IdGenerator';
import { LocalDate } from '../../domain/shared/LocalDate';
import type { Random } from '../../domain/shared/Random';
import type { SerialExecutor } from '../SerialExecutor';
import type { SettingsStore } from '../settings/SettingsStore';

/**
 * 演習（始める → 答える → 次へ → 閉じて再開。design.md 2.8）。取得 → ドメインの操作 → 保存の段取りだけを書く。
 * 変更操作は共有の SerialExecutor で1つずつ実行する（取り込み・回答が割り込んで上書きしないように）
 */
export class QuizService {
  constructor(
    private readonly questions: QuestionRepository,
    private readonly records: LearningRecordRepository,
    private readonly sessions: QuizSessionRepository,
    private readonly settings: SettingsStore,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly random: Random,
    private readonly serial: SerialExecutor,
    /** 「復習の日が来た問題」の決め方（design.md 2.4） */
    private readonly review: ReviewPolicy,
  ) {}

  /** 条件に合う問題の数（問題数の上限は数えない。出題条件の画面の「該当 n問」） */
  async countMatching(criteria: QuizCriteria): Promise<number> {
    const [questions, records] = await Promise.all([this.questions.findAll(), this.learningRecords()]);
    return countMatching(questions, records, criteria, this.reviewContext());
  }

  /**
   * 選んで始める。選択肢の表示の順は設定（シャッフル）で決めて保存する（再開しても同じ順）。
   * 途中の演習があれば終わったものにする（答えた分は回答として記録済み）。終わった演習は新しい順に残す数だけ残す。
   * 「5分だけ解く」（対象が 'short'）は時間で区切る（PR 31）。条件に合う問題が無ければ ValidationError
   */
  start(criteria: QuizCriteria): Promise<QuizSession> {
    return this.serial.run(async () => {
      const [questions, records] = await Promise.all([this.questions.findAll(), this.learningRecords()]);
      const questionIds = selectQuestions(questions, records, criteria, this.random, this.reviewContext());
      return this.begin(criteria, questionIds, null, criteria.status === 'short' ? SHORT_QUIZ_MINUTES * 60_000 : null);
    });
  }

  /** 問題を探す（S14。PR 24。端末の中だけ。語が短ければ空） */
  async search(query: string): Promise<SearchHit[]> {
    return searchQuestions(await this.questions.findAll(), query, { minLength: SEARCH_MIN_LENGTH });
  }

  /**
   * 検索で当たった問題を ID の順に先頭から `SEARCH_QUIZ_LIMIT` 問まで始める（S14。PR 24）。
   * 条件は `searchCriteria`（探した語は保存しない）。当たらなければ ValidationError
   */
  startSearch(query: string): Promise<QuizSession> {
    return this.serial.run(async () => {
      const hits = searchQuestions(await this.questions.findAll(), query, { minLength: SEARCH_MIN_LENGTH });
      if (hits.length === 0) throw new ValidationError('questionIds', '探した語に当たる問題がありません');
      const ids = hits.slice(0, SEARCH_QUIZ_LIMIT).map((hit) => hit.question.id);
      return this.begin(searchCriteria(ids.length), ids, null);
    });
  }

  /**
   * 結果の画面から、その演習で間違えた問題・とばした問題だけをもう一度（出題の順は元の演習のまま。
   * 選択肢の表示の順は設定で決め直す。元が「5分だけ解く」でも時間では区切らない）。問題が無い（取り込みを消した科目だけ）なら ValidationError
   */
  retry(sessionId: string, which: RetryOrigin['which']): Promise<QuizSession> {
    return this.serial.run(async () => {
      const origin = await this.openSession(sessionId);
      const ids = which === 'wrong' ? origin.wrongIds() : origin.skippedIds();
      const found = await this.questions.findByIds(ids);
      return this.begin(
        origin.criteria,
        ids.filter((id) => found.has(id)),
        { sessionId, which },
      );
    });
  }

  /** 途中の演習（ホームの「続きから」）。無ければ null */
  activeSession(): Promise<QuizSession | null> {
    return this.sessions.findActive();
  }

  /** 演習（終わったものも。結果の画面） */
  session(id: string): Promise<QuizSession | null> {
    return this.sessions.findById(id);
  }

  /** 問題（取り込みを消した科目などで無ければ null） */
  questionOf(id: QuestionId): Promise<Question | null> {
    return this.questions.findById(id);
  }

  /** 見つかった問題だけ（結果の画面の一覧） */
  questionsOf(ids: readonly QuestionId[]): Promise<Map<QuestionId, Question>> {
    return this.questions.findByIds(ids);
  }

  /**
   * いまの問題に答える。回答を先に保存し、次にセッションを保存する（間で閉じても回答は失われない。
   * 再開すると同じ問題がまだ答えていない状態で出るだけ）。答え済み・終わった演習・問題が無ければ DomainError。
   * unsure: 答える前に「自信なし」を押していたら、回答の次に印も保存する（PR 20）
   */
  answer(sessionId: string, chosenKey: ChoiceKey, elapsedMs: number, unsure = false): Promise<QuizSession> {
    return this.serial.run(async () => {
      const session = await this.openSession(sessionId);
      const question = await this.questions.findById(session.currentId());
      if (question === null) throw new DomainError('問題が見つかりません');
      const now = this.clock.now();
      const answer = Answer.create({ id: this.ids.generate(), question, chosenKey, now, elapsedMs, mode: 'practice', sessionId });
      // 先にセッションの操作を確かめる（答え済みなどで断るときは、回答も保存しない）
      const answered = session.answer(answer, now);
      await this.records.addAnswer(answer);
      if (unsure) await this.records.saveAnswerMark(AnswerMark.create({ answerId: answer.id, questionId: answer.questionId, unsure: true, now }));
      await this.sessions.save(answered);
      return answered;
    });
  }

  /**
   * 押し間違えた回答を取り消して、答える前に戻す（PR 32。次へ進む前だけ）。回答は消さずに取り消しの印を付け、記録には数えない。
   * 印を先に保存し、次にセッションを保存する（間で閉じても、もう一度取り消せる）
   */
  retract(sessionId: string): Promise<QuizSession> {
    return this.serial.run(async () => {
      const session = await this.openSession(sessionId);
      const now = this.clock.now();
      const result = session.currentResult();
      const retracted = session.retract(now);
      if (result?.kind === 'answered') {
        const unsure = latestMarks(await this.records.findAnswerMarks()).get(result.answerId)?.unsure ?? false;
        await this.records.saveAnswerMark(AnswerMark.create({ answerId: result.answerId, questionId: session.currentId(), unsure, retracted: true, now }));
      }
      await this.sessions.save(retracted);
      return retracted;
    });
  }

  /** 答えずに次へ（記録しない。design.md 8.2 Q6）。最後の問題なら終わる */
  skip(sessionId: string): Promise<QuizSession> {
    return this.move(sessionId, (session, now) => session.skip(now));
  }

  /** 答えた後に次の問題へ。最後の問題なら終わる */
  next(sessionId: string): Promise<QuizSession> {
    return this.move(sessionId, (session, now) => session.next(now));
  }

  /** 回答とブックマーク・印から、全問題分の記録（対象の「未回答だけ」「間違いノート」「ブックマーク」「復習の日が来た問題」に使う） */
  private async learningRecords(): Promise<LearningRecords> {
    const [answers, bookmarks, marks] = await Promise.all([this.records.findAnswers(), this.records.findBookmarks(), this.records.findAnswerMarks()]);
    return LearningRecords.from(answers, bookmarks, marks);
  }

  /** 「復習の日が来た問題」の方式と今日（時計の端末ローカルの日付）。試験日があれば、試験日以降になる予定日を仕上げの期間に分けて早める（PR 18・PR 28） */
  private reviewContext(): ReviewContext {
    return reviewContextFor(this.review, LocalDate.fromDate(this.clock.now()), this.settings.get().examDate, FINAL_REVIEW_DAYS);
  }

  /** 演習・回答・問題が変わったら知らせる（別のタブでの変更も）。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void {
    const unsubscribes = [this.sessions.subscribe(listener), this.records.subscribe(listener), this.questions.subscribe(listener)];
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  }

  /**
   * 新しい演習を保存する（serial の中で呼ぶ）。選択肢の表示の順は設定（シャッフル）で決める。
   * 途中の演習があれば終わったものにし、終わった演習は新しい順に残す数だけ残す
   */
  private async begin(criteria: QuizCriteria, questionIds: readonly QuestionId[], retryOf: RetryOrigin | null, timeLimitMs: number | null = null): Promise<QuizSession> {
    const shuffle = this.settings.get().shuffleChoices;
    const now = this.clock.now();
    const session = QuizSession.start({
      id: this.ids.generate(),
      criteria,
      retryOf,
      timeLimitMs,
      questionIds,
      choiceOrders: questionIds.map(() => (shuffle ? ChoiceOrder.shuffled(this.random) : ChoiceOrder.identity())),
      now,
    });
    const previous = await this.sessions.findActive();
    if (previous !== null) await this.sessions.save(previous.finish(now));
    await this.sessions.save(session);
    await this.sessions.prune(FINISHED_SESSIONS_KEEP);
    return session;
  }

  /** 進めて、問題が見つからない位置（取り込みを消した科目など）はとばす（design.md 2.8） */
  private move(sessionId: string, step: (session: QuizSession, now: Date) => QuizSession): Promise<QuizSession> {
    return this.serial.run(async () => {
      const now = this.clock.now();
      let session = step(await this.openSession(sessionId), now);
      if (!session.isFinished()) {
        const found = await this.questions.findByIds(session.questionIds.slice(session.position));
        while (!session.isFinished() && !found.has(session.currentId())) session = session.skip(now);
      }
      await this.sessions.save(session);
      return session;
    });
  }

  private async openSession(sessionId: string): Promise<QuizSession> {
    const session = await this.sessions.findById(sessionId);
    if (session === null) throw new DomainError('演習が見つかりません');
    return session;
  }
}
