import { firstAttemptAccuracy, type FirstAttemptCounts, type FirstAttemptWeek } from '../../domain/learning/FirstAttemptStats';
import { latestAccuracy } from '../../domain/learning/LearningRecords';
import { allAttemptsAccuracy, averageElapsedMs, type RecommendationReason, type StatsCounts } from '../../domain/learning/LearningStats';
import { SG_CASE_SLOW_ANSWER_MS, SG_SLOW_ANSWER_MS, SLOW_ANSWER_MS } from '../../domain/learning/slowAnswer';
import type { CertificationCode } from '../../domain/question/Certification';
import { elapsedText, ratioText } from './quiz';

/**
 * 学習診断（S12）の表示用の文言（design.md 5.3）。分類の名前は取り込んだ問題のものをそのまま出す（ここでは作らない）
 */

/**
 * 提案の理由（「正答率 48%（回答済み 25問）」「初回の正答率 40%（今は 80%）未回答 12問」「未回答 22問」「間違いノート 4問」）。
 * 画面ではかたまりごとに折り返すので、かたまりに分けて返す（つなげると1つの文）
 */
export function reasonParts(reason: RecommendationReason): readonly string[] {
  switch (reason.kind) {
    case 'low-accuracy':
      return [`正答率 ${ratioText(reason.accuracy)}`, `（回答済み ${reason.answeredCount}問）`];
    case 'low-first-accuracy':
      return [
        `初回の正答率 ${ratioText(reason.firstAccuracy)}`,
        `（今は ${ratioText(reason.accuracy)}）`,
        `${reason.rest === 'unanswered' ? '未回答' : '間違いノート'} ${reason.count}問`,
      ];
    case 'unanswered':
      return [`未回答 ${reason.count}問`];
    case 'mistakes':
      return [`間違いノート ${reason.count}問`];
  }
}

/** 正答率（最新の回答。「72%」、答えていなければ「—」） */
export function accuracyText(counts: StatsCounts): string {
  return ratioText(latestAccuracy(counts));
}

/** 行の下の小さな文（「回答済み 45 / 150問・すべての回答では 65%・平均 52秒」。答えていなければ回答済みだけ） */
export function statsDetailText(counts: StatsCounts): string {
  const answered = `回答済み ${counts.answeredCount} / ${counts.questionCount}問`;
  const all = allAttemptsAccuracy(counts);
  const average = averageElapsedMs(counts);
  return all === null || average === null ? answered : `${answered}・すべての回答では ${ratioText(all)}・平均 ${elapsedText(average)}`;
}

/** 1問あたりの平均（「1問あたり 平均 52秒」。答えていなければ null。PR 21） */
export function averageText(counts: StatsCounts): string | null {
  const average = averageElapsedMs(counts);
  return average === null ? null : `1問あたり 平均 ${elapsedText(average)}`;
}

/** 本番のペースとの比べ（秒にそろえて。「本番のペース（約41秒）より 11秒遅いです。」「本番のペース（約41秒）以内です。」） */
export function paceComparisonText(averageMs: number, paceMs: number): string {
  const pace = Math.round(paceMs / 1000);
  const late = Math.round(averageMs / 1000) - pace;
  return late > 0 ? `本番のペース（約${pace}秒）より ${late}秒遅いです。` : `本番のペース（約${pace}秒）以内です。`;
}

/** 同じ誤りを繰り返した問題の決まり（回数は REPEATED_MISTAKE_COUNT。PR 22） */
export function repeatedRuleText(times: number): string {
  return `間違いノートにある問題のうち、同じ誤りの肢を${times}回以上選んだ問題です。思い込みで間違えているかもしれません。間違いノートを卒業すると外れます。`;
}

/** 時間がかかった問題の決まり（しきい値は domain/learning/slowAnswer.ts。科目B のある資格は「2分00秒（科目B は 7分30秒）」と両方を書く） */
export function slowRuleText(certification: CertificationCode): string {
  const limit = certification === 'sg' ? `${elapsedText(SG_SLOW_ANSWER_MS)}（科目B は ${elapsedText(SG_CASE_SLOW_ANSWER_MS)}）` : `${Math.round(SLOW_ANSWER_MS / 1000)}秒`;
  return `正解したけれど、最後に答えたときに${limit}より長くかかった問題です。次に${limit}以内で正解すると外れます。`;
}

/** 実力の目安の割合（「64%」。答えていなければ「—」。PR 30） */
export function firstAttemptText(counts: FirstAttemptCounts): string {
  return ratioText(firstAttemptAccuracy(counts));
}

/** 実力の目安の行の下の文（「29 / 45問 正解」） */
export function firstAttemptDetailText(counts: FirstAttemptCounts): string {
  return `${counts.firstCorrectCount} / ${counts.answeredCount}問 正解`;
}

/** 解き直した後の正答率との比べ（「最新の回答での正答率は 72%です。」） */
export function latestComparisonText(counts: StatsCounts): string {
  return `最新の回答での正答率は ${accuracyText(counts)}です。`;
}

/** 週の行の名前（「12/6〜12/12」） */
export function weekRangeText(week: Pick<FirstAttemptWeek, 'startsOn'>): string {
  const end = week.startsOn.plusDays(6);
  return `${week.startsOn.month}/${week.startsOn.day}〜${end.month}/${end.day}`;
}
