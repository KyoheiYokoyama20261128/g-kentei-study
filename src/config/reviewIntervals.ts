/**
 * 間隔をあけた復習の間隔（日。design.md 2.4・8.2 Q8）。間違えたら1日後、予定日以降に正解するたびに
 * 3・7・14・30日後と延ばし、30日後の復習で正解したら終わる
 */
export const REVIEW_INTERVALS_DAYS: readonly number[] = Object.freeze([1, 3, 7, 14, 30]);
