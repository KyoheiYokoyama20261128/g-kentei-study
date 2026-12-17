import { latestAccuracy } from '../../domain/learning/LearningRecords';
import { allAttemptsAccuracy, type RecommendationReason, type StatsCounts } from '../../domain/learning/LearningStats';
import { ratioText } from './quiz';

/**
 * 学習診断（S12）の表示用の文言（design.md 5.3）。分類の名前は取り込んだ問題のものをそのまま出す（ここでは作らない）
 */

/**
 * 提案の理由（「正答率 48%（回答済み 25問）」「未回答 22問」「間違いノート 4問」）。
 * 画面ではかたまりごとに折り返すので、かたまりに分けて返す（つなげると1つの文）
 */
export function reasonParts(reason: RecommendationReason): readonly string[] {
  switch (reason.kind) {
    case 'low-accuracy':
      return [`正答率 ${ratioText(reason.accuracy)}`, `（回答済み ${reason.answeredCount}問）`];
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

/** 行の下の小さな文（「回答済み 45 / 150問・すべての回答では 65%」。答えていなければ回答済みだけ） */
export function statsDetailText(counts: StatsCounts): string {
  const answered = `回答済み ${counts.answeredCount} / ${counts.questionCount}問`;
  const all = allAttemptsAccuracy(counts);
  return all === null ? answered : `${answered}・すべての回答では ${ratioText(all)}`;
}
