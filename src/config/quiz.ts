/**
 * 演習の調整できる定数（design.md 2.8）
 */

/** 終わった演習のセッションを何件まで残すか（結果の画面・「間違えた問題をもう一度」に使う。古いものから消す） */
export const FINISHED_SESSIONS_KEEP = 30;

/** ホームの「すぐに解く」の問題数（design.md 5.3 S1） */
export const QUICK_START_LIMIT = 10;

/** ホームの「5分だけ解く」の時間（分。design.md 2.5・5.3 S1。PR 31） */
export const SHORT_QUIZ_MINUTES = 5;

/** 「5分だけ解く」で用意しておく問題の数（1問10秒で解いても5分もつ数。時間が来たところで終わる） */
export const SHORT_QUIZ_MAX_QUESTIONS = 30;

/** 出題条件（S2）の問題数の選択肢（null は「すべて」。design.md 5.3 S2） */
export const QUESTION_COUNT_OPTIONS: readonly (number | null)[] = [10, 20, 30, null];

/** 出題条件（S2）を初めて開いたときの問題数 */
export const DEFAULT_QUESTION_COUNT = 10;
