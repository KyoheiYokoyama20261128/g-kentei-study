import type { MockExamRepository } from '../../domain/exam/MockExamRepository';
import type { LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import type { QuestionRepository, SkippedQuestionsReport } from '../../domain/question/QuestionRepository';
import type { QuizSessionRepository } from '../../domain/quiz/QuizSessionRepository';

/** 読み込めなかった（壊れた）レコードの報告（ホームに1回出す。design.md 3.3） */
export interface SkippedRecordsReport {
  /** 問題（その科目を取り込み直すよう案内する）。無ければ null */
  readonly questions: SkippedQuestionsReport | null;
  /** 回答・演習・模試のレコードの数（読み飛ばして続ける） */
  readonly records: number;
}

/**
 * 読み飛ばしたレコードの報告をまとめて受け取る（mochimono-check の takeSkippedDataReport と同じ考え方）。
 * 報告はリポジトリが読み込んだときに溜まるので、画面の読み込みが終わってから呼ぶ。1回取ったら、新しく見つかるまで null
 */
export class SkippedRecordsService {
  constructor(
    private readonly questions: QuestionRepository,
    private readonly records: LearningRecordRepository,
    private readonly sessions: QuizSessionRepository,
    private readonly exams: MockExamRepository,
  ) {}

  async takeReport(): Promise<SkippedRecordsReport | null> {
    const [questions, answers, sessions, exams] = await Promise.all([
      this.questions.takeSkippedReport(),
      this.records.takeSkippedCount(),
      this.sessions.takeSkippedCount(),
      this.exams.takeSkippedCount(),
    ]);
    const records = answers + sessions + exams;
    return questions === null && records === 0 ? null : { questions, records };
  }
}
