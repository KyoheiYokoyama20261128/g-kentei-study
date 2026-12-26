import { SHORT_QUIZ_MINUTES } from '../../config/quiz';
import { SUBJECT_SHORT_NAMES } from '../../config/subjects';
import type { Answer } from '../../domain/learning/Answer';
import { labelOfChoiceKey, type ChoiceKey } from '../../domain/question/ChoiceKey';
import type { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import type { Difficulty } from '../../domain/question/Difficulty';
import type { ExplanationBlock, Question } from '../../domain/question/Question';
import type { QuizCriteria, QuizSource, QuizStatus } from '../../domain/quiz/QuizCriteria';
import type { QuizSession, SessionProgress, TimeBox } from '../../domain/quiz/QuizSession';

/**
 * 演習・結果・問題の詳細の表示用の文言（design.md 5.3 S3〜S5）。
 * 問題の文（教材の中身）はここでは作らず、番号・記号・数だけを組み立てる
 */

const DIFFICULTY_NAMES: Readonly<Record<Difficulty, string>> = { basic: '基礎', standard: '標準', advanced: '応用' };

export function difficultyName(difficulty: Difficulty): string {
  return DIFFICULTY_NAMES[difficulty];
}

/** 「5分だけ解く」（ホームのボタンと「続きから」の見出し。PR 31） */
export const SHORT_QUIZ_LABEL = `${SHORT_QUIZ_MINUTES}分だけ解く`;

/** 出題の対象の短い名前（すべては書かない） */
const STATUS_NAMES: Readonly<Record<QuizStatus, string | null>> = {
  all: null,
  unanswered: '未回答',
  mistakes: '間違いノート',
  bookmarked: 'ブックマーク',
  due: '復習の日',
  today: '今日のメニュー',
  slow: '時間がかかった',
  repeated: '同じ誤り',
  search: '検索した問題',
  short: SHORT_QUIZ_LABEL,
};

/** 出どころの短い名前（すべては書かない。design.md 4.8） */
const SOURCE_NAMES: Readonly<Record<QuizSource, string | null>> = { all: null, textbook: '教材だけ', added: '追加だけ' };

/**
 * 出題条件を短く（「全科目・未回答・シャッフル」「全科目・追加だけ・未回答」。問題数は進み具合で出すので入れない）。
 * 学習診断から始めた演習は分野（「機械学習・大分類の名前」。2つ以上なら「2分野」）。同じ小分類の演習（PR 25）は「機械学習・小分類の名前」
 */
export function criteriaText(criteria: QuizCriteria): string {
  // 今日のメニューは全科目の復習と未回答（PR 18）。ほかの条件は付かない
  if (criteria.status === 'today') return '今日のメニュー';
  if (criteria.status === 'short') return SHORT_QUIZ_LABEL;
  // 検索で当たった問題（PR 24）。探した語は持たない
  if (criteria.status === 'search') return '検索した問題';
  const parts: string[] = [];
  const [category] = criteria.categories;
  if (category !== undefined && criteria.categories.length === 1) parts.push(`${SUBJECT_SHORT_NAMES[category.subject]}・${category.minor ?? category.major}`);
  else if (criteria.categories.length > 1) parts.push(`${criteria.categories.length}分野`);
  else if (criteria.subjects.length === 0) parts.push('全科目');
  else if (criteria.subjects.length <= 2) parts.push(criteria.subjects.map((s) => SUBJECT_SHORT_NAMES[s]).join('・'));
  else parts.push(`${criteria.subjects.length}科目`);
  const source = SOURCE_NAMES[criteria.source];
  if (source !== null) parts.push(source);
  if (criteria.difficulties.length > 0) parts.push(criteria.difficulties.map(difficultyName).join('・'));
  const status = STATUS_NAMES[criteria.status];
  if (status !== null) parts.push(status);
  if (criteria.order === 'shuffled') parts.push('シャッフル');
  return parts.join('・');
}

/** 「続きから」のカードの見出し（やり直しの演習なら何のやり直しか） */
export function sessionTitle(session: Pick<QuizSession, 'criteria' | 'retryOf'>): string {
  if (session.retryOf?.which === 'wrong') return '間違えた問題をもう一度';
  if (session.retryOf?.which === 'skipped') return 'とばした問題';
  return criteriaText(session.criteria);
}

/** 結果の画面のやり直しのボタン（「間違えた3問をもう一度」「とばした2問を解く」。下のバーで折り返さない長さに） */
export function retryLabel(which: 'wrong' | 'skipped', count: number): string {
  return which === 'wrong' ? `間違えた${count}問をもう一度` : `とばした${count}問を解く`;
}

/** 出題条件（S2）で出す問題の数（該当の数と問題数の小さいほう。null はすべて） */
export function plannedCount(matching: number, limit: number | null): number {
  return limit === null ? matching : Math.min(matching, limit);
}

/** 出題条件（S2）の「該当 128問（このうち 10問を出します）」。問題数より少なければ「（すべて出します）」 */
export function matchingText(matching: number, limit: number | null): string {
  if (matching === 0) return '該当 0問';
  const planned = plannedCount(matching, limit);
  return planned < matching ? `該当 ${matching}問（このうち ${planned}問を出します）` : `該当 ${matching}問（すべて出します）`;
}

/** 出題条件（S2）の問題数のチップ（「10問」「すべて」） */
export function questionCountLabel(limit: number | null): string {
  return limit === null ? 'すべて' : `${limit}問`;
}

/** 「12 / 30問目」。時間で区切る演習（PR 31）は用意した数を出さず「3問目・あと約4分」 */
export function positionText(session: Pick<QuizSession, 'position' | 'questionIds' | 'timeBox'>): string {
  if (session.timeBox !== null) return `${session.position + 1}問目・${timeLeftText(session.timeBox)}`;
  return `${session.position + 1} / ${session.questionIds.length}問目`;
}

/** 演習の画面（S3）の見出し（「12 / 30」。時間で区切る演習は positionText と同じ） */
export function quizTitle(session: Pick<QuizSession, 'position' | 'questionIds' | 'timeBox'>): string {
  return session.timeBox !== null ? positionText(session) : `${session.position + 1} / ${session.questionIds.length}`;
}

/** 進み具合の棒の値（answered はいまの問題に答えたか）。時間で区切る演習は使った時間 */
export function quizProgress(session: Pick<QuizSession, 'position' | 'questionIds' | 'timeBox'>, answered: boolean): { value: number; max: number } {
  if (session.timeBox !== null) return { value: session.timeBox.spentMs, max: session.timeBox.limitMs };
  return { value: session.position + (answered ? 1 : 0), max: session.questionIds.length };
}

/** 残りの時間（分に切り上げる。操作のたびに変わり、秒は出さない） */
function timeLeftText(box: TimeBox): string {
  const left = box.limitMs - box.spentMs;
  return left > 0 ? `あと約${Math.ceil(left / 60_000)}分` : '時間になりました';
}

/** 時間が来て終わった演習の結果に添える文（「5分たちました。おつかれさまでした」） */
export function timeUpText(box: TimeBox): string {
  return `${Math.round(box.limitMs / 60_000)}分たちました。おつかれさまでした`;
}

/** 問題の上の小さな行（「GK02・大分類・標準」。分類の名前は取り込んだ問題のもの） */
export function questionMetaText(question: Pick<Question, 'subject' | 'majorCategory' | 'difficulty'>): string {
  return `${question.subject}・${question.majorCategory}・${difficultyName(question.difficulty)}`;
}

/** 採点の結果（記号・文字。読み上げ用の文も）。correctLabel は表示の記号（シャッフルした後の記号） */
export function verdict(isCorrect: boolean, correctLabel: string): { mark: string; title: string; detail: string; spoken: string } {
  return isCorrect
    ? { mark: '○', title: '正解', detail: '', spoken: '正解' }
    : { mark: '✗', title: '不正解', detail: `正解は ${correctLabel}`, spoken: `不正解。正解は${correctLabel}` };
}

/** 解説の見出し（記号は表示の記号。「ア（あなたの回答）の解説」「ウ（正解）の解説」「総合解説」「イの解説」） */
export function explanationHeading(block: ExplanationBlock, order: ChoiceOrder): string {
  if (block.kind === 'overall') return '総合解説';
  const label = order.labelOf(block.key);
  if (block.role === 'chosen') return `${label}（あなたの回答）の解説`;
  if (block.role === 'correct' || block.role === 'chosen-correct') return `${label}（正解）の解説`;
  return `${label}の解説`;
}

/** シャッフルしたときに添える教材の記号（「教材ではイ」。並べ替えていなければ null。design.md 8.2 Q4） */
export function sourceLabelText(key: ChoiceKey, order: ChoiceOrder): string | null {
  return order.isIdentity() ? null : `教材では${labelOfChoiceKey(key)}`;
}

/** 割合（0〜1）を「72%」に。null なら「—」 */
export function ratioText(ratio: number | null): string {
  return ratio === null ? '—' : `${Math.round(ratio * 100)}%`;
}

export function percentText(part: number, whole: number): string {
  return ratioText(whole === 0 ? null : part / whole);
}

/** 結果の画面の要約（「30問中 24問 正解（80%）」と「とばした 2問」） */
export function resultSummary(progress: SessionProgress): { score: string; skipped: string | null } {
  return {
    score: `${progress.total}問中 ${progress.correct}問 正解（${percentText(progress.correct, progress.total)}）`,
    skipped: progress.skipped > 0 ? `とばした ${progress.skipped}問` : null,
  };
}

/** 所要時間（「41秒」「1分05秒」） */
export function elapsedText(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}秒`;
  return `${Math.floor(seconds / 60)}分${String(seconds % 60).padStart(2, '0')}秒`;
}

/** 同じ誤りを繰り返した問題の印（S8 の間違いノートの行。PR 22） */
export const REPEATED_MISTAKE_LABEL = '同じ誤り';

/** 演習（S3）で前にも同じ誤りの肢を選んでいたとき（表示の記号で。「前にもこの肢（イ）を選んで間違えています（2回目）。」） */
export function repeatedChoiceNote(label: string, count: number): string {
  return `前にもこの肢（${label}）を選んで間違えています（${count}回目）。思い込みがないか、解説を確かめてください。`;
}

/** 問題の詳細（S5）の同じ誤り（教材の記号で。「イを3回選んで間違えています」） */
export function repeatedMistakeText(mistake: { key: ChoiceKey; count: number }): string {
  return `${labelOfChoiceKey(mistake.key)}を${mistake.count}回選んで間違えています`;
}

/** 回答に付ける「自信なし」の印の名前（演習の切り替えボタン・履歴。PR 20） */
export const UNSURE_LABEL = '自信なし';

/** 回答の履歴の1行（端末の日時で「12/17 20:03」・記号・選んだ肢は教材の記号。「自信なし」の印があれば結果に添える） */
export function answerHistoryText(answer: Pick<Answer, 'answeredAt' | 'isCorrect' | 'chosenKey' | 'elapsedMs'>, unsure = false): {
  when: string;
  mark: string;
  result: string;
  detail: string;
} {
  const at = answer.answeredAt;
  const when = `${at.getMonth() + 1}/${at.getDate()} ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  return {
    when,
    mark: answer.isCorrect ? '○' : '✗',
    result: `${answer.isCorrect ? '正解' : '不正解'}${unsure ? `（${UNSURE_LABEL}）` : ''}`,
    detail: `${labelOfChoiceKey(answer.chosenKey)}を選択・${elapsedText(answer.elapsedMs)}`,
  };
}

/** 問題の詳細の「同じ小分類」の文（PR 25。「この問題の小分類「…」には 4問あります（この問題を含む）。」） */
export function sameMinorText(minor: string, count: number): string {
  return `この問題の小分類「${minor}」には ${count}問あります（この問題を含む）。番号の順にまとめて解けます。`;
}

/** 問題の詳細の［同じ小分類の 4問を解く］（PR 25） */
export function sameMinorLabel(count: number): string {
  return `同じ小分類の${count}問を解く`;
}
