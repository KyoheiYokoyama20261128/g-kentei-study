import type { Question } from '../question/Question';
import { LocalDate } from '../shared/LocalDate';
import { ValidationError } from '../shared/errors';
import type { LearningRecord } from './LearningRecord';
import type { LearningRecords } from './LearningRecords';

/**
 * 間隔をあけた復習の予定（design.md 2.4。第3段階）。予定は保存せず、回答の並びから毎回導く。
 * 方式を変えるときはこのインターフェースの実装を差し替える（記録の形は変わらない）
 */
export interface ReviewPolicy {
  /** 次に復習する日。対象外（一度も間違えていない）・卒業済みなら null */
  dueOn(record: LearningRecord): LocalDate | null;
}

/**
 * 既定の方式: 間違えたら（「自信なし」の印を付けた正解も）段階 0（intervals[0] 日後。既定は翌日）。予定日以降に正解したら次の段階
 * （その日から intervals[段階] 日後）。予定日より前の正解は段階を変えない（ほかの演習でたまたま解いた分で先に進めない）。
 * 最後の段階を過ぎたら復習を終える（null）。また間違えたら段階 0 に戻る。
 * 対象は一度でも間違えた問題だけ（8.2 Q8）。日付は端末ローカルのタイムゾーンで数える
 */
export class IntervalReviewPolicy implements ReviewPolicy {
  private readonly intervals: readonly number[];

  constructor(intervals: readonly number[]) {
    if (intervals.length === 0) throw new ValidationError('intervals', '復習の間隔が空です');
    for (const days of intervals) {
      if (!Number.isInteger(days) || days < 1) throw new ValidationError('intervals', `復習の間隔は1以上の整数です（${days}）`);
    }
    this.intervals = Object.freeze([...intervals]);
  }

  dueOn(record: LearningRecord): LocalDate | null {
    let stage = -1; // -1 は復習の対象でない（まだ間違えていない・卒業した）
    let due: LocalDate | null = null;
    for (const answer of record.answers) {
      const day = LocalDate.fromDate(answer.answeredAt);
      // 「自信なし」の印を付けた正解は間違いと同じ（PR 20）
      if (!record.isConfidentlyCorrect(answer)) {
        stage = 0;
        due = day.plusDays(this.intervals[0]!);
      } else if (due !== null && day.compareTo(due) >= 0) {
        stage += 1;
        const interval = this.intervals[stage];
        due = interval === undefined ? null : day.plusDays(interval);
      }
    }
    return due;
  }
}

/** 復習の日が来たか（予定日が今日以前） */
export function isDueForReview(policy: ReviewPolicy, record: LearningRecord, today: LocalDate): boolean {
  const due = policy.dueOn(record);
  return due !== null && due.compareTo(today) <= 0;
}

/** 出題で「復習の日が来た問題」を選ぶときに使う、方式と今日（端末ローカルの日付） */
export interface ReviewContext {
  readonly policy: ReviewPolicy;
  readonly today: LocalDate;
}

/**
 * 試験日に合わせた方式（design.md 2.4。PR 18）: もとの方式の予定日が試験日以降になるなら、試験日の前日に詰める
 * （試験の前にもう一度解けるように）。最後に答えた日が試験日の前日以降なら詰めない（前日に解いた問題が同じ日にまた出ないように）
 */
export class ExamDateReviewPolicy implements ReviewPolicy {
  constructor(
    private readonly base: ReviewPolicy,
    private readonly examDate: LocalDate,
  ) {}

  dueOn(record: LearningRecord): LocalDate | null {
    const due = this.base.dueOn(record);
    if (due === null) return null;
    const lastDay = this.examDate.plusDays(-1);
    if (due.compareTo(lastDay) <= 0) return due;
    const latest = record.latest();
    if (latest === null || LocalDate.fromDate(latest.answeredAt).compareTo(lastDay) >= 0) return due;
    return lastDay;
  }
}

/**
 * 今日と試験日から、復習の日を決める方式と今日（design.md 2.4。PR 18）。試験日があり、今日が試験日より前なら
 * `ExamDateReviewPolicy` で詰める。試験日が無い・当日・過ぎた後は、もとの方式のまま
 */
export function reviewContextFor(policy: ReviewPolicy, today: LocalDate, examDate: LocalDate | null): ReviewContext {
  if (examDate === null || today.compareTo(examDate) >= 0) return { policy, today };
  return { policy: new ExamDateReviewPolicy(policy, examDate), today };
}

/** 復習の日が来た問題の1行（問題・記録・予定日） */
export interface ReviewEntry {
  readonly question: Question;
  readonly record: LearningRecord;
  readonly dueOn: LocalDate;
}

/**
 * 復習の日が来た問題（ホームの「今日の復習」・S8 の復習の日のタブ）。いまある問題だけを、渡した問題の順（科目 → 番号）で返す
 */
export function dueForReview(questions: readonly Question[], records: LearningRecords, context: ReviewContext): ReviewEntry[] {
  return questions.flatMap((question): ReviewEntry[] => {
    const record = records.of(question.id);
    const due = context.policy.dueOn(record);
    return due !== null && due.compareTo(context.today) <= 0 ? [{ question, record, dueOn: due }] : [];
  });
}
