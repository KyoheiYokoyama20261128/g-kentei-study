/**
 * 問題の検索（S14。PR 24。design.md 2.2・5.3）の調整できる定数
 */

/** 探し始める文字数（空白を除く。1文字だと助詞などでほぼすべてに当たるため） */
export const SEARCH_MIN_LENGTH = 2;

/** 一覧に出す数（多いときは先頭から。絞り込むよう知らせる） */
export const SEARCH_DISPLAY_LIMIT = 100;

/** ［n問を解く］で出す数の上限（先頭から。出題条件の問題数の選択肢の最大にそろえる） */
export const SEARCH_QUIZ_LIMIT = 30;

/** 当たった箇所の前後に出す文字数 */
export const SEARCH_SNIPPET_RADIUS = 24;
