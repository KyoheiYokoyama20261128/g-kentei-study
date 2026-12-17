/**
 * 教材の PDF の形式の定数（要件「教材PDFの形式」・design.md 4.3）。
 * 実物（tests/fixtures/。コミットしない）での調整は、手元の fixture テスト（PdfJsReader.fixture.test.ts）で行う
 */

/** 1冊の問題の数（番号は 0001〜0150） */
export const QUESTIONS_PER_BOOK = 150;

/** 左（問題）と右（答え・解説）の境目。ページ幅に対する割合。断片の x がこれより小さければ左 */
export const LEFT_COLUMN_RATIO = 0.46;

/** 問題番号の断片の形（4桁の数字だけ） */
export const NUMBER_PATTERN = /^\d{4}$/;
/** 問題番号の断片は、x がこれより小さい（左の端にある） */
export const NUMBER_MAX_X = 90;

/** 問題の上端の境目は、番号の y からこの分だけ上（分類と難易度の行が番号より少し上にあることがあるため） */
export const REGION_TOP_ABOVE_NUMBER = 14;

/** ページの下端のこの高さ（pt）は著作権表示などの帯として、問題に混ぜない */
export const FOOTER_BAND = 25;
/**
 * ページの下端のこの高さ（pt）の中で、著作権表示らしい行は問題に混ぜない。
 * 下端の近くに限るのは、解説の中の「無断…」などの文を消さないため
 */
export const FOOTER_SEARCH_HEIGHT = 60;
/** 著作権表示らしい行 */
export const COPYRIGHT_PATTERN = /©|copyright|all rights reserved|無断転載|無断複製/i;

/** 見出しから探す科目コード */
export const SUBJECT_CODE_PATTERN = /GK0[1-6]/g;

/** 断片の y の差が、文字の高さのこの割合以内なら同じ行 */
export const SAME_LINE_RATIO = 0.5;
/** 同じ行の断片の間が、文字の高さのこの割合以上空いていたら空白を1つ入れる */
export const WORD_GAP_RATIO = 0.25;
/** 行の間が、普段の行の間のこの倍以上空いていたら段落の区切り（改行を残す） */
export const PARAGRAPH_GAP_RATIO = 1.5;
/** 行頭がこれなら改行を残す（箇条書き・丸数字・(1)） */
export const LIST_ITEM_START = /^(?:[・•]|[①-⑳]|[(（]\d{1,2}[)）])/u;

/** 分類の行（`大分類 > 小分類 ｜ 難易度：基礎`）。`>`・`｜`・`：` は全角・半角の両方 */
export const CATEGORY_LINE_PATTERN = /^(.+?)\s*[>＞]\s*(.+?)\s*[|｜]\s*難易度\s*[：:]\s*(\S+)\s*$/u;
/** 分類の行が改行されていても、この行数までは1つの行としてつなげて読む */
export const CATEGORY_MAX_LINES = 3;
/** 分類の行の終わりの目印 */
export const DIFFICULTY_MARK = /難易度\s*[：:]/u;

/*
 * ここから下の印は「詰めた形」（labelMatch.ts。字を普通の形に直し、空白を除いたもの）に対して合わせる。
 * 詰めた形では全角の「：」も半角の「:」になる。比の記号「∶」も受け付ける
 */
const COLON = '[:∶]';

/** 選択肢・肢ごとの解説の記号の印（`ア：`） */
export function choiceLabelPattern(label: string): RegExp {
  return new RegExp(`^${label}${COLON}`, 'u');
}
/** 右側の1問分の始まり（`正答：ウ`）。行の先頭でなくてもよい（前に番号・見出しがある形。ANSWER_PREFIX_MAX） */
export const ANSWER_LABEL = new RegExp(`正答${COLON}`, 'u');
/** 「正答：」の前に置けるもの（番号・記号・短い見出し）の長さ（詰めた形の字の数）。これより長い・句点を含むなら文の中の言葉 */
export const ANSWER_PREFIX_MAX = 20;
/** 肢ごとの解説の正誤の印 */
export const CORRECT_MARK = /^【正】/u;
export const WRONG_MARK = /^【誤】/u;
/** 総合解説の始まり */
export const OVERALL_LABEL = new RegExp(`^総合解説${COLON}`, 'u');
/** 「対象：」の行（シラバスの版と基準日） */
export const SYLLABUS_LABEL = new RegExp(`^対象${COLON}`, 'u');

/** 調査用の情報（design.md 4.5）で、行の先頭から見せる字の数 */
export const SHAPE_LENGTH = 12;

/** 参考: 難易度の内訳（基礎45・標準75・応用30） */
export const EXPECTED_DIFFICULTY_COUNTS = { basic: 45, standard: 75, advanced: 30 } as const;
/** 参考: 大分類の数と、1つの大分類の問題の数 */
export const EXPECTED_MAJOR_CATEGORY_COUNT = 5;
export const QUESTIONS_PER_MAJOR_CATEGORY = 30;
