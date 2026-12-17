import type { LearningRecord } from '../learning/LearningRecord';
import type { LearningRecords } from '../learning/LearningRecords';
import { isDueForReview, type ReviewContext } from '../learning/ReviewPolicy';
import type { Question } from '../question/Question';
import { QuestionId } from '../question/QuestionId';
import { shuffle, type Random } from '../shared/Random';
import { isSameCategory, type QuizCriteria, type QuizStatus } from './QuizCriteria';

/** 対象に入るか（すべて・未回答だけ・間違いノート・ブックマーク・復習の日が来た問題・今日のメニュー・時間がかかった問題・同じ誤りを繰り返した問題） */
function statusFilter(status: QuizStatus, review: ReviewContext): (record: LearningRecord) => boolean {
  switch (status) {
    case 'all':
      return () => true;
    case 'unanswered':
      return (record) => !record.isAnswered();
    case 'mistakes':
      return (record) => record.isInMistakeNotebook();
    case 'bookmarked':
      return (record) => record.isBookmarked();
    case 'due':
      return (record) => isDueForReview(review.policy, record, review.today);
    case 'search':
      // 検索の演習は当たった問題を渡して始める（条件だけでは選べない。PR 24）
      return () => false;
    case 'today':
      return (record) => isDueForReview(review.policy, record, review.today) || !record.isAnswered();
    case 'slow':
      return (record) => record.isSlowCorrect();
    case 'repeated':
      return (record) => record.hasRepeatedMistake();
  }
}

/** 条件（出どころ・科目・分野・難易度・対象）に合う問題（科目 → 番号の順。追加した問題は教材の問題の後） */
function matching(questions: readonly Question[], records: LearningRecords, criteria: QuizCriteria, review: ReviewContext): Question[] {
  const inStatus = statusFilter(criteria.status, review);
  return questions
    .filter((q) => criteria.source === 'all' || q.source === criteria.source)
    .filter((q) => criteria.subjects.length === 0 || criteria.subjects.includes(q.subject))
    .filter((q) => criteria.categories.length === 0 || criteria.categories.some((c) => isSameCategory(c, { subject: q.subject, major: q.majorCategory })))
    .filter((q) => criteria.difficulties.length === 0 || criteria.difficulties.includes(q.difficulty))
    .filter((q) => inStatus(records.of(q.id)))
    .sort((a, b) => QuestionId.compare(a.id, b.id));
}

/**
 * 条件に合う問題の数（出題条件の画面の「該当 n問」。問題数の上限は数えない）。
 * review は「復習の日が来た問題」を選ぶときの方式と今日（端末ローカルの日付）
 */
export function countMatching(questions: readonly Question[], records: LearningRecords, criteria: QuizCriteria, review: ReviewContext): number {
  return matching(questions, records, criteria, review).length;
}

/**
 * 条件に合う問題を選び、出題の順に並べる（design.md 2.5）。
 * シャッフルなら全体を並べ替えてから問題数で切る。順番どおりなら先頭から（未回答だけ＋順番どおりなら「続きの未回答」から順に出る）
 */
export function selectQuestions(
  questions: readonly Question[],
  records: LearningRecords,
  criteria: QuizCriteria,
  random: Random,
  review: ReviewContext,
): QuestionId[] {
  const found = matching(questions, records, criteria, review).map((q) => q.id);
  const arrange = (ids: QuestionId[]) => (criteria.order === 'shuffled' ? shuffle(ids, random) : ids);
  // 今日のメニューは、復習の日が来た問題を先に、続けて未回答（それぞれの中で順番どおり・シャッフル。PR 18）
  let ordered: QuestionId[];
  if (criteria.status === 'today') {
    const isDue = (id: QuestionId) => isDueForReview(review.policy, records.of(id), review.today);
    ordered = [...arrange(found.filter(isDue)), ...arrange(found.filter((id) => !isDue(id)))];
  } else {
    ordered = arrange(found);
  }
  return criteria.limit === null ? ordered : ordered.slice(0, criteria.limit);
}
