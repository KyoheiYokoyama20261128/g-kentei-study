import { describe, expect, it } from 'vitest';
import type { SkippedQuestionsReport } from '../../domain/question/QuestionRepository';
import { InMemoryLearningRecordRepository } from '../../infrastructure/repository/InMemoryLearningRecordRepository';
import { InMemoryMockExamRepository } from '../../infrastructure/repository/InMemoryMockExamRepository';
import { InMemoryQuestionRepository } from '../../infrastructure/repository/InMemoryQuestionRepository';
import { InMemoryQuizSessionRepository } from '../../infrastructure/repository/InMemoryQuizSessionRepository';
import { SkippedRecordsService } from './SkippedRecordsService';

/** 報告を1回だけ返すリポジトリ（壊れたレコードを読み飛ばした IndexedDB の実装の代わり） */
class ReportingQuestions extends InMemoryQuestionRepository {
  constructor(private report: SkippedQuestionsReport | null) {
    super();
  }
  override async takeSkippedReport(): Promise<SkippedQuestionsReport | null> {
    const report = this.report;
    this.report = null;
    return report;
  }
}

class ReportingRecords extends InMemoryLearningRecordRepository {
  constructor(private count: number) {
    super();
  }
  override async takeSkippedCount(): Promise<number> {
    const count = this.count;
    this.count = 0;
    return count;
  }
}

class ReportingSessions extends InMemoryQuizSessionRepository {
  constructor(private count: number) {
    super();
  }
  override async takeSkippedCount(): Promise<number> {
    const count = this.count;
    this.count = 0;
    return count;
  }
}

class ReportingExams extends InMemoryMockExamRepository {
  constructor(private count: number) {
    super();
  }
  override async takeSkippedCount(): Promise<number> {
    const count = this.count;
    this.count = 0;
    return count;
  }
}

function reporting(questions: SkippedQuestionsReport | null, answers: number, sessions: number, exams = 0) {
  return new SkippedRecordsService(
    new ReportingQuestions(questions),
    new ReportingRecords(answers),
    new ReportingSessions(sessions),
    new ReportingExams(exams),
  );
}

describe('SkippedRecordsService', () => {
  it('読み飛ばしたレコードが無ければ null', async () => {
    const service = new SkippedRecordsService(
      new InMemoryQuestionRepository(),
      new InMemoryLearningRecordRepository(),
      new InMemoryQuizSessionRepository(),
      new InMemoryMockExamRepository(),
    );
    expect(await service.takeReport()).toBeNull();
  });

  it('問題の報告と、回答・演習・模試の数の合計をまとめて1回だけ返す', async () => {
    const service = reporting({ count: 2, subjects: ['GK03'] }, 3, 1, 2);
    expect(await service.takeReport()).toEqual({ questions: { count: 2, subjects: ['GK03'] }, records: 6 });
    expect(await service.takeReport()).toBeNull();
  });

  it('回答・演習だけなら questions は null', async () => {
    expect(await reporting(null, 0, 2).takeReport()).toEqual({ questions: null, records: 2 });
  });
});
