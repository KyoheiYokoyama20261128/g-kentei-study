import { DIFFICULTIES, type Difficulty } from '../question/Difficulty';
import type { Question } from '../question/Question';
import { QuestionId } from '../question/QuestionId';
import { SUBJECT_CODES, type SubjectCode } from '../question/SubjectCode';
import { isSameCategory, quizCriteria, type QuizCategory, type QuizCriteria } from '../quiz/QuizCriteria';
import type { LearningRecord } from './LearningRecord';
import type { LearningRecords } from './LearningRecords';
import { slowAnswerMsOf } from './slowAnswer';

/**
 * 集計の数（design.md 2.4 LearningStats）。正答率は「回答済みの問題のうち最新の回答が正解の割合」（latestAccuracy。8.2 Q12）と、
 * 参考の「すべての回答のうち正解の割合」（allAttemptsAccuracy）
 */
export interface StatsCounts {
  /** 取り込んだ問題の数 */
  readonly questionCount: number;
  /** 1回以上答えた問題の数 */
  readonly answeredCount: number;
  /** 最新の回答が正解の問題の数 */
  readonly latestCorrectCount: number;
  /** 初めての回答が正解の問題の数（実力の目安。解き直しても変わらない。PR 33） */
  readonly firstCorrectCount: number;
  /** すべての回答の数 */
  readonly attemptCount: number;
  /** すべての回答のうち正解の数 */
  readonly correctAttemptCount: number;
  /** 間違いノートに残っている問題の数 */
  readonly mistakeCount: number;
  /** すべての回答の所要時間の合計（ミリ秒。平均 = これ ÷ attemptCount。PR 21） */
  readonly totalElapsedMs: number;
  /** 時間がかかった問題（最新の回答が正解で時間がかかった）の数（PR 21） */
  readonly slowCount: number;
  /** 同じ誤りを繰り返した問題（間違いノートにあり、同じ誤りの肢を2回以上選んだ）の数（PR 22） */
  readonly repeatedMistakeCount: number;
}

/** 分野（科目と大分類）ごとの集計 */
export interface CategoryStats extends StatsCounts {
  readonly category: QuizCategory;
}

/** 科目ごとの集計と、その科目の分野ごとの集計（大分類は問題の番号の順に初めて出てきた順） */
export interface SubjectStats extends StatsCounts {
  readonly subject: SubjectCode;
  readonly categories: readonly CategoryStats[];
}

export interface DifficultyStats extends StatsCounts {
  readonly difficulty: Difficulty;
}

/** 学習診断の集計（S12）。科目・難易度は問題があるものだけを決まった順に */
export interface LearningStats {
  readonly total: StatsCounts;
  readonly subjects: readonly SubjectStats[];
  readonly difficulties: readonly DifficultyStats[];
}

/** すべての回答のうち正解の割合（0〜1。答えていなければ null）。最新の回答の正答率の参考に出す（8.2 Q12） */
export function allAttemptsAccuracy(counts: Pick<StatsCounts, 'attemptCount' | 'correctAttemptCount'>): number | null {
  return counts.attemptCount === 0 ? null : counts.correctAttemptCount / counts.attemptCount;
}

/** 1回の回答の平均の所要時間（ミリ秒。答えていなければ null。PR 21） */
export function averageElapsedMs(counts: Pick<StatsCounts, 'attemptCount' | 'totalElapsedMs'>): number | null {
  return counts.attemptCount === 0 ? null : counts.totalElapsedMs / counts.attemptCount;
}

/** まだ答えていない問題の数 */
export function unansweredCount(counts: Pick<StatsCounts, 'questionCount' | 'answeredCount'>): number {
  return counts.questionCount - counts.answeredCount;
}

function countOf(entries: readonly { readonly question: Question; readonly record: LearningRecord }[]): StatsCounts {
  let answeredCount = 0;
  let latestCorrectCount = 0;
  let firstCorrectCount = 0;
  let attemptCount = 0;
  let correctAttemptCount = 0;
  let mistakeCount = 0;
  let totalElapsedMs = 0;
  let slowCount = 0;
  let repeatedMistakeCount = 0;
  for (const { question, record } of entries) {
    if (record.isAnswered()) answeredCount += 1;
    if (record.isLatestCorrect()) latestCorrectCount += 1;
    if (record.first()?.isCorrect === true) firstCorrectCount += 1;
    attemptCount += record.attemptCount();
    correctAttemptCount += record.correctCount();
    if (record.isInMistakeNotebook()) mistakeCount += 1;
    totalElapsedMs += record.totalElapsedMs();
    if (record.isSlowCorrect(slowAnswerMsOf(question.subject))) slowCount += 1;
    if (record.hasRepeatedMistake()) repeatedMistakeCount += 1;
  }
  return { questionCount: entries.length, answeredCount, latestCorrectCount, firstCorrectCount, attemptCount, correctAttemptCount, mistakeCount, totalElapsedMs, slowCount, repeatedMistakeCount };
}

/**
 * いまある問題とその記録から、全体・科目（と分野）・難易度ごとに集計する（design.md 2.4）。
 * 記録はいまある問題の分だけを数える（取り込みを消した科目の回答は入らない）
 */
export function learningStats(questions: readonly Question[], records: LearningRecords): LearningStats {
  const sorted = [...questions].sort((a, b) => QuestionId.compare(a.id, b.id));
  const recordsOf = (list: readonly Question[]) => list.map((question) => ({ question, record: records.of(question.id) }));
  const subjects = SUBJECT_CODES.flatMap((subject): SubjectStats[] => {
    const inSubject = sorted.filter((q) => q.subject === subject);
    if (inSubject.length === 0) return [];
    const majors = [...new Set(inSubject.map((q) => q.majorCategory))];
    const categories = majors.map((major): CategoryStats => {
      const category: QuizCategory = Object.freeze({ subject, major });
      return { category, ...countOf(recordsOf(inSubject.filter((q) => q.majorCategory === major))) };
    });
    return [{ subject, categories, ...countOf(recordsOf(inSubject)) }];
  });
  const difficulties = DIFFICULTIES.flatMap((difficulty): DifficultyStats[] => {
    const inDifficulty = sorted.filter((q) => q.difficulty === difficulty);
    return inDifficulty.length === 0 ? [] : [{ difficulty, ...countOf(recordsOf(inDifficulty)) }];
  });
  return { total: countOf(recordsOf(sorted)), subjects, difficulties };
}

/** 提案のしきい値（design.md 2.4。値は src/config/diagnosisRules.ts） */
export interface DiagnosisRules {
  /** 正答率で選ぶのに要る、回答済みの問題の数（これより少ない分野は正答率では選ばない） */
  readonly minAnsweredForAccuracy: number;
  /** 正答率（最新の回答）がこれより低い分野を「苦手」として先に出す（0〜1） */
  readonly weakAccuracyBelow: number;
  /** 初めての回答の正答率がこれより低い分野を、解き直して正答率が上がっていても先に出す（0〜1。PR 33） */
  readonly weakFirstAccuracyBelow: number;
  /** 提案の数 */
  readonly maxRecommendations: number;
  /** 提案から始める演習の問題数 */
  readonly quizLimit: number;
}

/** 提案の理由（画面では「正答率 48%」「初回の正答率 40%」「未回答 22問」「間違いノート 4問」） */
export type RecommendationReason =
  | { readonly kind: 'low-accuracy'; readonly accuracy: number; readonly answeredCount: number }
  /** 初めての回答の正答率が低い（PR 33）。rest は始める演習で出す問題（まだ解いていない問題か、間違いノートの問題）とその数 */
  | { readonly kind: 'low-first-accuracy'; readonly firstAccuracy: number; readonly accuracy: number; readonly rest: 'unanswered' | 'mistakes'; readonly count: number }
  | { readonly kind: 'unanswered'; readonly count: number }
  | { readonly kind: 'mistakes'; readonly count: number };

/** 次にやるべき分野（理由と、その分野で演習を始める条件） */
export interface Recommendation {
  readonly category: QuizCategory;
  readonly reason: RecommendationReason;
  readonly criteria: QuizCriteria;
}

/** 分野の一覧（科目の順、科目の中は大分類が初めて出てきた順） */
export function categoriesOf(stats: LearningStats): CategoryStats[] {
  return stats.subjects.flatMap((s) => s.categories);
}

/**
 * 次にやるべき分野（design.md 2.4）。分野（科目, 大分類）ごとに、次の順で選び、上から maxRecommendations 個を返す（同じ分野は1回だけ）。
 * 1. 回答済みが minAnsweredForAccuracy 問以上で、正答率が weakAccuracyBelow より低い分野（正答率の低い順。同じなら回答済みの多い順）
 * 2. 回答済みが minAnsweredForAccuracy 問以上で、初めての回答の正答率が weakFirstAccuracyBelow より低い分野（低い順。同じなら回答済みの多い順）。
 *    解き直した問題だけ解けていて、初めて見る問題は落としやすい分野（PR 33）。初めての回答の正答率は解き直しても変わらないので、
 *    ずっと残らないよう、まだ解いていない問題か間違いノートの問題がある分野だけにする
 * 3. まだ解いていない問題がある分野（未回答の多い順）
 * 4. 間違いノートに残っている問題がある分野（多い順）
 * どれも同じなら分野の並び（科目 → 大分類が出てきた順）。始める条件は、1 はその分野をシャッフルで、2 は未回答（無ければ間違いノート）を、
 * 3 は未回答を（続きの未回答から出る）、4 は間違いノートを順番どおりに、それぞれ quizLimit 問
 */
export function recommend(stats: LearningStats, rules: DiagnosisRules): Recommendation[] {
  const all = categoriesOf(stats).map((category, index) => ({ stats: category, index }));
  const criteriaFor = (category: QuizCategory, status: 'all' | 'unanswered' | 'mistakes') =>
    quizCriteria({
      subjects: [],
      difficulties: [],
      categories: [category],
      status,
      order: status === 'all' ? 'shuffled' : 'sequential',
      limit: rules.quizLimit,
    });
  const accuracyOf = (s: CategoryStats) => s.latestCorrectCount / s.answeredCount;

  const weak = all
    .filter(({ stats: s }) => s.answeredCount >= rules.minAnsweredForAccuracy && accuracyOf(s) < rules.weakAccuracyBelow)
    .sort((a, b) => accuracyOf(a.stats) - accuracyOf(b.stats) || b.stats.answeredCount - a.stats.answeredCount || a.index - b.index)
    .map(({ stats: s }): Recommendation => ({
      category: s.category,
      reason: { kind: 'low-accuracy', accuracy: accuracyOf(s), answeredCount: s.answeredCount },
      criteria: criteriaFor(s.category, 'all'),
    }));
  const firstAccuracyOf = (s: CategoryStats) => s.firstCorrectCount / s.answeredCount;
  const weakAtFirst = all
    .filter(({ stats: s }) => s.answeredCount >= rules.minAnsweredForAccuracy && firstAccuracyOf(s) < rules.weakFirstAccuracyBelow)
    .filter(({ stats: s }) => unansweredCount(s) > 0 || s.mistakeCount > 0)
    .sort((a, b) => firstAccuracyOf(a.stats) - firstAccuracyOf(b.stats) || b.stats.answeredCount - a.stats.answeredCount || a.index - b.index)
    .map(({ stats: s }): Recommendation => {
      const rest = unansweredCount(s) > 0 ? 'unanswered' : 'mistakes';
      const count = rest === 'unanswered' ? unansweredCount(s) : s.mistakeCount;
      return {
        category: s.category,
        reason: { kind: 'low-first-accuracy', firstAccuracy: firstAccuracyOf(s), accuracy: accuracyOf(s), rest, count },
        criteria: criteriaFor(s.category, rest),
      };
    });
  const unanswered = all
    .filter(({ stats: s }) => unansweredCount(s) > 0)
    .sort((a, b) => unansweredCount(b.stats) - unansweredCount(a.stats) || a.index - b.index)
    .map(({ stats: s }): Recommendation => ({
      category: s.category,
      reason: { kind: 'unanswered', count: unansweredCount(s) },
      criteria: criteriaFor(s.category, 'unanswered'),
    }));
  const mistakes = all
    .filter(({ stats: s }) => s.mistakeCount > 0)
    .sort((a, b) => b.stats.mistakeCount - a.stats.mistakeCount || a.index - b.index)
    .map(({ stats: s }): Recommendation => ({
      category: s.category,
      reason: { kind: 'mistakes', count: s.mistakeCount },
      criteria: criteriaFor(s.category, 'mistakes'),
    }));

  const picked: Recommendation[] = [];
  for (const candidate of [...weak, ...weakAtFirst, ...unanswered, ...mistakes]) {
    if (picked.length >= rules.maxRecommendations) break;
    if (!picked.some((p) => isSameCategory(p.category, candidate.category))) picked.push(candidate);
  }
  return picked;
}
