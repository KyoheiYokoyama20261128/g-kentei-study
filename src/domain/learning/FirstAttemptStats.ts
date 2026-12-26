import type { Question } from '../question/Question';
import { SUBJECT_CODES, type SubjectCode } from '../question/SubjectCode';
import { LocalDate } from '../shared/LocalDate';
import { ValidationError } from '../shared/errors';
import type { LearningRecords } from './LearningRecords';

/**
 * 実力の目安（design.md 2.4・5.3 S12。PR 30）。問題ごとの初めての回答だけで数える正答率。
 * 解き直しても変わらないので、覚えた答えで上がらず、初めて見る問題をどれだけ解けるかの目安になる
 */
export interface FirstAttemptCounts {
  /** 1回以上答えた問題の数 */
  readonly answeredCount: number;
  /** そのうち、初めての回答が正解だった問題の数 */
  readonly firstCorrectCount: number;
}

export interface FirstAttemptWeek extends FirstAttemptCounts {
  /** 週の始まり（日曜。学習カレンダーと同じ） */
  readonly startsOn: LocalDate;
}

export interface FirstAttemptStats {
  readonly total: FirstAttemptCounts;
  /** 答えた問題がある科目だけ（科目の順） */
  readonly subjects: readonly (FirstAttemptCounts & { readonly subject: SubjectCode })[];
  /** 初めて答えた問題がある週だけ（古い順。新しいほうから `maxWeeks` 週） */
  readonly weeks: readonly FirstAttemptWeek[];
}

/** 初めての回答の正答率（0〜1）。答えていなければ null */
export function firstAttemptAccuracy(counts: FirstAttemptCounts): number | null {
  return counts.answeredCount === 0 ? null : counts.firstCorrectCount / counts.answeredCount;
}

/** 実力の目安を集計する。対象はいまある問題。週は初めて答えた日時の端末ローカルの日付で分ける */
export function firstAttemptStats(questions: readonly Question[], records: LearningRecords, maxWeeks: number): FirstAttemptStats {
  if (!Number.isInteger(maxWeeks) || maxWeeks < 1) throw new ValidationError('maxWeeks', `週の数は1以上の整数です（${maxWeeks}）`);
  const attempts = questions.flatMap((question) => {
    const first = records.of(question.id).first();
    if (first === null) return [];
    const day = LocalDate.fromDate(first.answeredAt);
    return [{ subject: question.subject, isCorrect: first.isCorrect, week: day.plusDays(-day.dayOfWeek()).toString() }];
  });
  const count = (list: typeof attempts): FirstAttemptCounts => ({ answeredCount: list.length, firstCorrectCount: list.filter((a) => a.isCorrect).length });
  const weeks = [...new Set(attempts.map((a) => a.week))].sort().slice(-maxWeeks);
  return {
    total: count(attempts),
    subjects: SUBJECT_CODES.map((subject) => ({ subject, ...count(attempts.filter((a) => a.subject === subject)) })).filter((s) => s.answeredCount > 0),
    weeks: weeks.map((week) => ({ startsOn: LocalDate.parse(week), ...count(attempts.filter((a) => a.week === week)) })),
  };
}
