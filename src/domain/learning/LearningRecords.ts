import type { Question } from '../question/Question';
import type { QuestionId } from '../question/QuestionId';
import { SUBJECT_CODES, type SubjectCode } from '../question/SubjectCode';
import type { Answer } from './Answer';
import { LearningRecord } from './LearningRecord';

/** 科目ごとの数（ホームの科目の一覧。design.md 2.4） */
export interface SubjectOverview {
  readonly subject: SubjectCode;
  /** 取り込んだ問題の数 */
  readonly questionCount: number;
  /** 1回以上答えた問題の数 */
  readonly answeredCount: number;
  /** 最新の回答が正解の問題の数（正答率 = これ ÷ answeredCount。design.md 8.2 Q12） */
  readonly latestCorrectCount: number;
}

export interface LearningOverview {
  /** 科目の順（6科目すべて。取り込んでいない科目は問題の数が 0） */
  readonly subjects: readonly SubjectOverview[];
  readonly total: Omit<SubjectOverview, 'subject'>;
}

/**
 * 正答率（回答済みの問題のうち、最新の回答が正解の割合。0〜1。design.md 8.2 Q12）。
 * 1問も答えていなければ null（画面では「—」）
 */
export function latestAccuracy(counts: Pick<SubjectOverview, 'answeredCount' | 'latestCorrectCount'>): number | null {
  return counts.answeredCount === 0 ? null : counts.latestCorrectCount / counts.answeredCount;
}

/** 全問題分の記録（回答から作る。design.md 2.4） */
export class LearningRecords {
  private constructor(private readonly byQuestion: ReadonlyMap<QuestionId, LearningRecord>) {}

  static from(answers: readonly Answer[]): LearningRecords {
    const grouped = new Map<QuestionId, Answer[]>();
    for (const answer of answers) {
      const list = grouped.get(answer.questionId) ?? [];
      list.push(answer);
      grouped.set(answer.questionId, list);
    }
    return new LearningRecords(new Map([...grouped].map(([id, list]) => [id, LearningRecord.of(id, list)])));
  }

  /** その問題の記録（答えていなければ空の記録） */
  of(id: QuestionId): LearningRecord {
    return this.byQuestion.get(id) ?? LearningRecord.of(id, []);
  }

  /** 科目ごとの「問題の数・回答済み・最新の回答が正解」と合計。いまある問題の記録だけを数える */
  overview(questions: readonly Question[]): LearningOverview {
    const subjects = SUBJECT_CODES.map((subject): SubjectOverview => {
      const records = questions.filter((q) => q.subject === subject).map((q) => this.of(q.id));
      return {
        subject,
        questionCount: records.length,
        answeredCount: records.filter((r) => r.isAnswered()).length,
        latestCorrectCount: records.filter((r) => r.isLatestCorrect()).length,
      };
    });
    const sum = (pick: (s: SubjectOverview) => number) => subjects.reduce((total, s) => total + pick(s), 0);
    return {
      subjects,
      total: {
        questionCount: sum((s) => s.questionCount),
        answeredCount: sum((s) => s.answeredCount),
        latestCorrectCount: sum((s) => s.latestCorrectCount),
      },
    };
  }
}
