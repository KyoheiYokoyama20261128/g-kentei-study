import type { QuestionId } from '../question/QuestionId';
import { LocalDate } from '../shared/LocalDate';
import type { LearningRecords } from './LearningRecords';

/**
 * 1周の見通し（design.md 2.4。PR 26）。「1周」は、いま取り込んである問題すべてに1回以上答えること。
 * ペースは今日を除く直近 `windowDays` 日に初めて答えた問題の数の1日あたり（答えなかった日も数える。8.2 Q23）
 */

/** 試験日との比べ（試験日があり、まだ前日以前のときだけ） */
export interface ExamOutlook {
  readonly examDate: LocalDate;
  /** 今日から試験日の前日までの日数（今日を含む） */
  readonly daysLeft: number;
  /** 試験日の前日までに1周するのに要る1日あたりの数（`ceil(残り ÷ daysLeft)`） */
  readonly requiredPerDay: number;
  /** いまのペースで試験日の前日までに1周できるか */
  readonly onTrack: boolean;
  /** 間に合わないとき、いまのペースより1日あたり何問多く要るか（間に合うなら 0） */
  readonly extraPerDay: number;
}

export type LapForecast =
  | {
      /** すべての問題に答えた */
      readonly kind: 'done';
      readonly total: number;
    }
  | {
      readonly kind: 'progress';
      readonly total: number;
      /** 1回以上答えた問題の数 */
      readonly answered: number;
      readonly remaining: number;
      /** 直近の1日あたりに初めて答えた問題の数（小数） */
      readonly pacePerDay: number;
      /** いまのペースで1周し終わる見込みの日（今日を1日目として数える）。ペースが 0 なら null */
      readonly finishOn: LocalDate | null;
      readonly exam: ExamOutlook | null;
    };

/**
 * 1周の見通しを出す。`questionIds` はいま取り込んである問題、`examDate` は設定の試験日（無ければ null）。
 * 問題が1問も無ければ null
 */
export function lapForecast(
  today: LocalDate,
  questionIds: readonly QuestionId[],
  records: LearningRecords,
  examDate: LocalDate | null,
  windowDays: number,
): LapForecast | null {
  const ids = [...new Set(questionIds)];
  if (ids.length === 0) return null;
  const windowStart = today.plusDays(-windowDays);
  let answered = 0;
  let recent = 0;
  for (const id of ids) {
    const first = records.of(id).firstAnsweredAt();
    if (first === null) continue;
    answered++;
    const day = LocalDate.fromDate(first);
    if (day.compareTo(windowStart) >= 0 && day.compareTo(today) < 0) recent++;
  }
  const total = ids.length;
  const remaining = total - answered;
  if (remaining === 0) return { kind: 'done', total };

  const pacePerDay = recent / windowDays;
  const daysNeeded = pacePerDay > 0 ? Math.ceil(remaining / pacePerDay) : null;
  const finishOn = daysNeeded === null ? null : today.plusDays(daysNeeded - 1);

  let exam: ExamOutlook | null = null;
  const daysLeft = examDate === null ? 0 : today.daysBetween(examDate);
  if (examDate !== null && daysLeft > 0) {
    const requiredPerDay = Math.ceil(remaining / daysLeft);
    const onTrack = daysNeeded !== null && daysNeeded <= daysLeft;
    exam = { examDate, daysLeft, requiredPerDay, onTrack, extraPerDay: onTrack ? 0 : Math.max(1, Math.ceil(requiredPerDay - pacePerDay)) };
  }
  return { kind: 'progress', total, answered, remaining, pacePerDay, finishOn, exam };
}
