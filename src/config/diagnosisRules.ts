import type { DiagnosisRules } from '../domain/learning/LearningStats';

/**
 * 学習診断の提案のしきい値（design.md 2.4・5.3 S12）
 */
export const DIAGNOSIS_RULES: DiagnosisRules = Object.freeze({
  /** 回答済みが5問以上の分野だけを正答率で選ぶ（少ない問題数の正答率は当てにならないため） */
  minAnsweredForAccuracy: 5,
  /** 正答率が7割より低い分野を苦手として先に出す。7割以上の分野より、まだ解いていない問題の多い分野を先に出す */
  weakAccuracyBelow: 0.7,
  /**
   * 初めての回答の正答率が5割より低い分野も、解き直して正答率が上がっていても先に出す（PR 33）。
   * 初めて見る問題の正答率は低めに出るので、7割にするとほとんどの分野が入り、順番を付ける意味が無くなる
   */
  weakFirstAccuracyBelow: 0.5,
  /** 「次にやるべき分野」の数 */
  maxRecommendations: 3,
  /** 提案から始める演習の問題数（ホームの「すぐに解く」と同じ10問） */
  quizLimit: 10,
});

/** 実力の目安に出す週の数（新しい問題に答えた週だけを、新しいほうから。design.md 2.4。PR 30） */
export const FIRST_ATTEMPT_WEEKS = 8;
