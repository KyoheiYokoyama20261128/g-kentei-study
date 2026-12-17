import { DIAGNOSIS_RULES } from '../../config/diagnosisRules';
import { Bookmark } from '../../domain/learning/Bookmark';
import type { LearningRecord } from '../../domain/learning/LearningRecord';
import type { LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import { LearningRecords, type LearningOverview, type Notebook } from '../../domain/learning/LearningRecords';
import { learningStats, recommend, type LearningStats, type Recommendation } from '../../domain/learning/LearningStats';
import { StudyPlan, type TodayGoal } from '../../domain/learning/StudyPlan';
import type { QuestionId } from '../../domain/question/QuestionId';
import type { QuestionRepository } from '../../domain/question/QuestionRepository';
import type { Clock } from '../../domain/shared/Clock';
import type { LocalDate } from '../../domain/shared/LocalDate';
import type { SerialExecutor } from '../SerialExecutor';

/**
 * 学習記録の問い合わせとブックマーク（design.md 2.8）。記録は回答とブックマークから毎回導く（正答率・間違いノート・診断は保存しない）。
 * 復習（第3段階）はその PR で足す
 */
export class LearningService {
  constructor(
    private readonly questions: QuestionRepository,
    private readonly records: LearningRecordRepository,
    private readonly clock: Clock,
    private readonly serial: SerialExecutor,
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
    return StudyPlan.of(examDate).todayGoal(
      today,
      questions.map((q) => q.id),
      LearningRecords.from(answers),
    );
  }

  /** 学習診断の集計（全体・科目と分野・難易度ごと。いまある問題だけ。design.md 2.4・5.3 S12） */
  async stats(): Promise<LearningStats> {
    const [questions, records] = await Promise.all([this.questions.findAll(), this.allRecords()]);
    return learningStats(questions, records);
  }

  /** 次にやるべき分野（理由と、その分野で演習を始める条件。しきい値は src/config/diagnosisRules.ts） */
  async recommendations(): Promise<Recommendation[]> {
    return recommend(await this.stats(), DIAGNOSIS_RULES);
  }

  /** ☆ を付ける・外す（外しても消さずに bookmarked: false で残す。design.md 2.4） */
  setBookmark(id: QuestionId, bookmarked: boolean): Promise<void> {
    return this.serial.run(() => this.records.saveBookmark(Bookmark.create(id, bookmarked, this.clock.now())));
  }

  /** 回答・ブックマーク・問題が変わったら知らせる（別のタブでの変更も）。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void {
    const unsubscribes = [this.records.subscribe(listener), this.questions.subscribe(listener)];
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  }

  private async allRecords(): Promise<LearningRecords> {
    const [answers, bookmarks] = await Promise.all([this.records.findAnswers(), this.records.findBookmarks()]);
    return LearningRecords.from(answers, bookmarks);
  }
}
