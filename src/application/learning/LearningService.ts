import { CALENDAR_WEEKS } from '../../config/calendar';
import { FINAL_REVIEW_DAYS, LAP_PACE_WINDOW_DAYS } from '../../config/studyPlan';
import { DIAGNOSIS_RULES, FIRST_ATTEMPT_WEEKS } from '../../config/diagnosisRules';
import { AnswerMark, latestMarks } from '../../domain/learning/AnswerMark';
import { Bookmark } from '../../domain/learning/Bookmark';
import { firstAttemptStats, type FirstAttemptStats } from '../../domain/learning/FirstAttemptStats';
import type { LearningRecord } from '../../domain/learning/LearningRecord';
import type { LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import { LearningRecords, type LearningOverview, type Notebook } from '../../domain/learning/LearningRecords';
import { learningStats, recommend, type LearningStats, type Recommendation } from '../../domain/learning/LearningStats';
import { dueForReview, reviewContextFor, type ReviewEntry, type ReviewPolicy } from '../../domain/learning/ReviewPolicy';
import { studyCalendar, type StudyCalendar } from '../../domain/learning/StudyCalendar';
import { StudyPlan, type TodayGoal } from '../../domain/learning/StudyPlan';
import { lapForecast, type LapForecast } from '../../domain/learning/LapForecast';
import type { QuestionId } from '../../domain/question/QuestionId';
import { packCodesOf } from '../../domain/question/questionPack';
import type { QuestionRepository } from '../../domain/question/QuestionRepository';
import type { Clock } from '../../domain/shared/Clock';
import type { LocalDate } from '../../domain/shared/LocalDate';
import type { SerialExecutor } from '../SerialExecutor';

/**
 * 学習記録の問い合わせとブックマーク・「自信なし」の印（design.md 2.8）。記録は回答とブックマーク・印から毎回導く
 * （正答率・間違いノート・診断・復習の予定は保存しない）
 */
export class LearningService {
  constructor(
    private readonly questions: QuestionRepository,
    private readonly records: LearningRecordRepository,
    private readonly clock: Clock,
    private readonly serial: SerialExecutor,
    /** 間隔をあけた復習の予定の決め方（design.md 2.4） */
    private readonly review: ReviewPolicy,
  ) {}

  /** 科目ごとの「取り込んだ問題数・回答済み・最新の回答が正解」（ホームの科目の一覧） */
  async overview(): Promise<LearningOverview> {
    const [questions, answers] = await Promise.all([this.questions.findAll(), this.records.findAnswers()]);
    return LearningRecords.from(answers).overview(questions);
  }

  /** 1問の履歴とブックマーク（問題の詳細・演習の ☆） */
  async recordOf(id: QuestionId): Promise<LearningRecord> {
    return (await this.allRecords()).of(id);
  }

  /** 間違いノートとブックマークの一覧（いまある問題だけ。科目 → 番号の順。design.md 5.3 S8） */
  async notebook(): Promise<Notebook> {
    const [questions, records] = await Promise.all([this.questions.findAll(), this.allRecords()]);
    return records.notebook(questions);
  }

  /**
   * 試験日までの日数と今日の目標（ホーム。design.md 2.4）。対象はいま取り込んである問題。
   * 試験日は設定から、今日は画面（useNow。0時で切り替わる）から受け取る
   */
  async todayGoal(examDate: LocalDate, today: LocalDate): Promise<TodayGoal> {
    const [questions, answers] = await Promise.all([this.questions.findAll(), this.records.findAnswers()]);
    return StudyPlan.of(examDate, FINAL_REVIEW_DAYS).todayGoal(
      today,
      questions.map((q) => q.id),
      LearningRecords.from(answers),
    );
  }

  /**
   * 1周の見通し（ホームの試験までのカード・学習診断。PR 26）。対象はいま取り込んである問題。
   * 今日は画面（useNow）から、試験日は設定から受け取る。ペースの日数は `LAP_PACE_WINDOW_DAYS`
   */
  async lapForecast(today: LocalDate, examDate: LocalDate | null): Promise<LapForecast | null> {
    const [questions, answers] = await Promise.all([this.questions.findAll(), this.records.findAnswers()]);
    return lapForecast(
      today,
      questions.map((q) => q.id),
      LearningRecords.from(answers),
      examDate,
      LAP_PACE_WINDOW_DAYS,
    );
  }

  /**
   * 復習の日が来た問題（ホームの「今日の復習」・S8 の復習の日のタブ。いまある問題だけ。科目 → 番号の順）。
   * 今日は画面（useNow。0時で切り替わる）から、試験日は設定から受け取る（試験日があれば、試験日以降になる予定日を仕上げの期間に分けて早める。PR 18・PR 28）
   */
  async dueForReview(today: LocalDate, examDate: LocalDate | null): Promise<ReviewEntry[]> {
    const [questions, records] = await Promise.all([this.questions.findAll(), this.allRecords()]);
    return dueForReview(questions, records, reviewContextFor(this.review, today, examDate, FINAL_REVIEW_DAYS));
  }

  /**
   * 学習カレンダー（日ごとの回答数と続いた日数。ホームのカード・S13。PR 19）。取り込みを消した科目の回答も数える（学習した日なので）。
   * 今日は画面（useNow。0時で切り替わる）から受け取る
   */
  async calendar(today: LocalDate): Promise<StudyCalendar> {
    return studyCalendar(await this.records.findAnswers(), today, CALENDAR_WEEKS);
  }

  /** 学習診断の集計（全体・科目と分野・難易度ごと。いまある問題だけ。design.md 2.4・5.3 S12） */
  async stats(): Promise<LearningStats> {
    const [questions, records] = await Promise.all([this.questions.findAll(), this.allRecords()]);
    return learningStats(questions, records);
  }

  /** 実力の目安（初めての回答だけの正答率。全体・科目・週ごと。いまある問題だけ。PR 30） */
  async firstAttempts(): Promise<FirstAttemptStats> {
    const [questions, answers] = await Promise.all([this.questions.findAll(), this.records.findAnswers()]);
    return firstAttemptStats(questions, LearningRecords.from(answers), FIRST_ATTEMPT_WEEKS);
  }

  /** 次にやるべき分野（理由と、その分野で演習を始める条件。しきい値は src/config/diagnosisRules.ts） */
  async recommendations(): Promise<Recommendation[]> {
    return recommend(await this.stats(), DIAGNOSIS_RULES);
  }

  /**
   * 学習記録（回答・ブックマーク）に残っている追加した問題の記号（設定の画面の「次に作るファイルの記号」。design.md 4.8）。
   * 消したファイルの記号も入る（同じ記号を別のファイルに使わないように）
   */
  async recordedPackCodes(): Promise<string[]> {
    const [answers, bookmarks] = await Promise.all([this.records.findAnswers(), this.records.findBookmarks()]);
    return packCodesOf([...answers.map((a) => a.questionId), ...bookmarks.map((b) => b.questionId)]);
  }

  /** ☆ を付ける・外す（外しても消さずに bookmarked: false で残す。design.md 2.4） */
  setBookmark(id: QuestionId, bookmarked: boolean): Promise<void> {
    return this.serial.run(() => this.records.saveBookmark(Bookmark.create(id, bookmarked, this.clock.now())));
  }

  /**
   * 答えた後に「自信なし」の印を付ける・外す（外しても消さずに unsure: false で残す。回答は書き換えない。PR 20）。
   * 間違いノート・復習では、印を付けた正解を間違いと同じに扱う
   */
  setUnsure(answerId: string, questionId: QuestionId, unsure: boolean): Promise<void> {
    return this.serial.run(async () => {
      // 別のタブで取り消した回答なら、取り消したままにする（PR 32）
      const retracted = latestMarks(await this.records.findAnswerMarks()).get(answerId)?.retracted ?? false;
      await this.records.saveAnswerMark(AnswerMark.create({ answerId, questionId, unsure, retracted, now: this.clock.now() }));
    });
  }

  /** 回答・ブックマーク・問題が変わったら知らせる（別のタブでの変更も）。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void {
    const unsubscribes = [this.records.subscribe(listener), this.questions.subscribe(listener)];
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  }

  private async allRecords(): Promise<LearningRecords> {
    const [answers, bookmarks, marks] = await Promise.all([this.records.findAnswers(), this.records.findBookmarks(), this.records.findAnswerMarks()]);
    return LearningRecords.from(answers, bookmarks, marks);
  }
}
