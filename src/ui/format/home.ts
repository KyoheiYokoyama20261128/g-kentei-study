import { SHORT_QUIZ_MINUTES } from '../../config/quiz';
import { SUBJECT_SHORT_NAMES } from '../../config/subjects';
import type { SkippedRecordsReport } from '../../application/learning/SkippedRecordsService';
import type { BackupReminder } from '../../domain/learning/BackupReminder';
import { latestAccuracy, type SubjectOverview } from '../../domain/learning/LearningRecords';
import type { TodayMenu } from '../../domain/learning/StudyPlan';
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

/** 今日のメニューのカードの中身（「復習 3問＋新しい問題 12問」。0問の側は書かない。PR 18） */
export function todayMenuText(menu: TodayMenu): string {
  const parts: string[] = [];
  if (menu.review > 0) parts.push(`復習 ${menu.review}問`);
  if (menu.fresh > 0) parts.push(`新しい問題 ${menu.fresh}問`);
  return parts.join('＋');
}

/** ［5分だけ解く］の説明（PR 31） */
export function shortQuizNote(): string {
  return `${SHORT_QUIZ_MINUTES}分だけ解く: 復習を先に出し、${SHORT_QUIZ_MINUTES}分たったところで終わります。`;
}

/** バックアップの知らせ（設定へのリンクの文。PR 18） */
export function backupReminderText(reminder: BackupReminder): string {
  const head = reminder.kind === 'never' ? 'まだバックアップを書き出していません' : `前回のバックアップから${reminder.days}日たちました`;
  return `${head}。設定から書き出せます`;
}
