/**
 * 学習カレンダーの調整できる定数（design.md 2.4・5.3 S13。PR 19）
 */

/** 表示する週の数（今日の週を含む。iPhone の幅で1列ずつ並ぶ数） */
export const CALENDAR_WEEKS = 13;

/** 色の濃さの段階の下限（回答数。1問以上で段階1、10問以上で段階2…。0問は色なし） */
export const CALENDAR_LEVEL_THRESHOLDS: readonly number[] = Object.freeze([1, 10, 20, 40]);
