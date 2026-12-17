import { SUBJECT_SHORT_NAMES } from '../../config/subjects';
import type { SkippedRecordsReport } from '../../application/learning/SkippedRecordsService';
import { latestAccuracy, type SubjectOverview } from '../../domain/learning/LearningRecords';
import { ratioText } from './quiz';

/** ホーム（design.md 5.3 S1）の表示用の文言 */

/** 科目のカードの進み具合（「45 / 150問」: 答えた問題 / 取り込んだ問題） */
export function subjectProgressText(overview: Pick<SubjectOverview, 'answeredCount' | 'questionCount'>): string {
  return `${overview.answeredCount} / ${overview.questionCount}問`;
}

/** 科目のカードの正答率（「正答率 72%」。答えていなければ「正答率 —」） */
export function accuracyText(overview: Pick<SubjectOverview, 'answeredCount' | 'latestCorrectCount'>): string {
  return `正答率 ${ratioText(latestAccuracy(overview))}`;
}

/** 読み込めなかったレコードの知らせ（問題は科目を取り込み直す案内。回答・演習は数だけ。design.md 3.3） */
export function skippedRecordsLines(report: SkippedRecordsReport): string[] {
  const lines: string[] = [];
  if (report.questions !== null) {
    const { count, subjects } = report.questions;
    const target = subjects.length === 0 ? '教材' : subjects.map((s) => `${s}（${SUBJECT_SHORT_NAMES[s]}）`).join('・');
    lines.push(`読み込めない問題が${count}問ありました。${target}を取り込み直してください`);
  }
  if (report.records > 0) lines.push(`読み込めない学習の記録が${report.records}件ありました。その記録は使わずに続けます`);
  return lines;
}
