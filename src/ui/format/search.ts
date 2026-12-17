import { SEARCH_DISPLAY_LIMIT, SEARCH_MIN_LENGTH, SEARCH_QUIZ_LIMIT, SEARCH_SNIPPET_RADIUS } from '../../config/search';
import { labelOfChoiceKey } from '../../domain/question/ChoiceKey';
import type { SearchMatch } from '../../domain/question/QuestionSearch';

/**
 * 問題の検索（S14。PR 24。design.md 5.3）の表示の文。当たった箇所の抜き出しは画面に出すだけ（保存・外に送らない）
 */

/** 何も入れていない・短いときの案内 */
export const SEARCH_HINT = `${SEARCH_MIN_LENGTH}文字以上で探します。問題文・選択肢・解説・分類・問題 ID から探し、空白で区切るとすべての語を含む問題を探します。`;

/** 当たらなかったとき */
export const SEARCH_NONE = '当たる問題がありません。語を変えてみてください。';

/** 当たった欄の名前（選択肢と肢の解説は教材の記号。問題の詳細と同じ並びで見られるように） */
export function searchFieldLabel(match: Pick<SearchMatch, 'field' | 'key'>): string {
  switch (match.field) {
    case 'stem':
      return '問題文';
    case 'choice':
      return `選択肢${match.key === null ? '' : labelOfChoiceKey(match.key)}`;
    case 'choiceExplanation':
      return `${match.key === null ? '肢' : labelOfChoiceKey(match.key)}の解説`;
    case 'overall':
      return '総合解説';
    case 'category':
      return '分類';
    case 'id':
      return '問題 ID';
  }
}

/** 空白・改行を1つの空白にそろえる（抜き出しは1行で見せる） */
const oneLine = (text: string) => text.replace(/\s+/gu, ' ');

/**
 * 当たった箇所の前後を抜き出す（前後 `radius` 文字。切ったところには「…」）。hit は印を付けて出す
 */
export function searchSnippet(match: Pick<SearchMatch, 'text' | 'start' | 'end'>, radius = SEARCH_SNIPPET_RADIUS): { before: string; hit: string; after: string } {
  const from = Math.max(0, match.start - radius);
  const to = Math.min(match.text.length, match.end + radius);
  return {
    before: (from > 0 ? '…' : '') + oneLine(match.text.slice(from, match.start)),
    hit: oneLine(match.text.slice(match.start, match.end)),
    after: oneLine(match.text.slice(match.end, to)) + (to < match.text.length ? '…' : ''),
  };
}

/** 当たった数（「12問」。多ければ先頭だけ出すことを添える） */
export function searchCountText(count: number): string {
  return count > SEARCH_DISPLAY_LIMIT ? `${count}問（先頭の${SEARCH_DISPLAY_LIMIT}問を出します。語を足すと絞り込めます）` : `${count}問`;
}

/** 下のバーのボタン（「12問を解く」。多ければ「先頭の30問を解く」） */
export function searchStartLabel(count: number): string {
  return count > SEARCH_QUIZ_LIMIT ? `先頭の${SEARCH_QUIZ_LIMIT}問を解く` : `${count}問を解く`;
}
