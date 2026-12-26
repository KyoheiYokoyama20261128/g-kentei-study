/**
 * 間隔をあけた復習の間隔（日。design.md 2.4・8.2 Q8）。間違えたら1日後、予定日以降に正解するたびに
 * 3・7・14・30日後と延ばし、30日後の復習で正解したら終わる
 */
export const REVIEW_INTERVALS_DAYS: readonly number[] = Object.freeze([1, 3, 7, 14, 30]);

/**
 * 一度も間違えていない問題を、初めて正解した日から何日後に1回だけ確認するか（design.md 2.4・8.2 Q25。PR 28）。
 * 忘れた問題と、当てずっぽうで正解した問題を拾う
 */
export const CONFIRM_AFTER_DAYS = 21;
