import type { LearningRecord } from '../../domain/learning/LearningRecord';
import type { LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import { LearningRecords, type LearningOverview } from '../../domain/learning/LearningRecords';
import type { QuestionId } from '../../domain/question/QuestionId';
import type { QuestionRepository } from '../../domain/question/QuestionRepository';

/**
 * 学習記録の問い合わせ（design.md 2.8）。記録は回答の並びから毎回導く（保存しない）。
 * ブックマーク・間違いノート（第2段階）、診断・復習（第3段階）はそれぞれの PR で足す
 */
export class LearningService {
  constructor(
    private readonly questions: QuestionRepository,
    private readonly records: LearningRecordRepository,
  ) {}

  /** 科目ごとの「取り込んだ問題数・回答済み・最新の回答が正解」（ホームの科目の一覧） */
  async overview(): Promise<LearningOverview> {
    const [questions, answers] = await Promise.all([this.questions.findAll(), this.records.findAnswers()]);
    return LearningRecords.from(answers).overview(questions);
  }

  /** 1問の履歴（問題の詳細） */
  async recordOf(id: QuestionId): Promise<LearningRecord> {
    return LearningRecords.from(await this.records.findAnswersOf(id)).of(id);
  }

  /** 回答・問題が変わったら知らせる（別のタブでの変更も）。戻り値で購読をやめる */
  subscribe(listener: () => void): () => void {
    const unsubscribes = [this.records.subscribe(listener), this.questions.subscribe(listener)];
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  }
}
