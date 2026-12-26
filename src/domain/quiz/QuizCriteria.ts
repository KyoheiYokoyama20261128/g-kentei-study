import type { TodayMenu } from '../learning/StudyPlan';
import { DIFFICULTIES, isDifficulty, type Difficulty } from '../question/Difficulty';
import { SUBJECT_CODES, isSubjectCode, type SubjectCode } from '../question/SubjectCode';
import { ValidationError } from '../shared/errors';

/**
 * 対象: すべて・未回答だけ・間違いノート・ブックマーク・復習の日が来た問題（'due'。第3段階。PR 15）・
 * 今日のメニュー（'today'。復習の日が来た問題を先に、続けて未回答。ホームから始めるときだけ。S2 では選べない。PR 18）・
 * 時間がかかった問題（'slow'。PR 21）・同じ誤りを繰り返した問題（'repeated'。PR 22）・
 * 5分だけ解く（'short'。選び方は今日のメニューと同じで、時間で区切る。ホームから始めるときだけ。S2 では選べない。PR 31）・
 * 検索で当たった問題（'search'。PR 24。演習の見出しのためだけの値で、問題は検索で選んで渡す。探した語は持たない。S2 では選べない）
 */
export const QUIZ_STATUSES = ['all', 'unanswered', 'mistakes', 'bookmarked', 'due', 'today', 'slow', 'repeated', 'search', 'short'] as const;
export type QuizStatus = (typeof QUIZ_STATUSES)[number];

/** 出どころ: すべて・教材の問題だけ・追加した問題だけ（design.md 4.8。PR 17） */
export const QUIZ_SOURCES = ['all', 'textbook', 'added'] as const;
export type QuizSource = (typeof QUIZ_SOURCES)[number];

/**
 * 順番どおり（科目 → 番号）／シャッフル／科目を混ぜる（'mixed'。科目の中は番号の順。ホームの「今日のメニュー」と「すぐに解く」だけ。
 * S2 では選べない。PR 29）
 */
export const QUIZ_ORDERS = ['sequential', 'shuffled', 'mixed'] as const;
export type QuizOrder = (typeof QUIZ_ORDERS)[number];

/**
 * 分野（科目と大分類。design.md 2.4 LearningStats）。大分類の名前は取り込んだ問題のもの（教材の中身なのでアプリのコードには持たない）。
 * 同じ名前の大分類でも科目が違えば別の分野
 */
export interface QuizCategory {
  readonly subject: SubjectCode;
  readonly major: string;
  /**
   * 小分類（PR 25。問題の詳細の［同じ小分類の n問を解く］）。無ければ大分類のすべての小分類。
   * 名前は大分類と同じく取り込んだ問題のもの
   */
  readonly minor?: string;
}

/** 同じ分野か（小分類も比べる。無いものどうしは同じ） */
export function isSameCategory(a: QuizCategory, b: QuizCategory): boolean {
  return a.subject === b.subject && a.major === b.major && (a.minor ?? null) === (b.minor ?? null);
}

/** 問題がその分野に入るか（小分類が無い分野は、大分類のすべての小分類） */
export function categoryIncludes(category: QuizCategory, question: { readonly subject: SubjectCode; readonly majorCategory: string; readonly minorCategory: string }): boolean {
  return (
    category.subject === question.subject &&
    category.major === question.majorCategory &&
    (category.minor === undefined || category.minor === question.minorCategory)
  );
}

/** その問題と同じ小分類の問題をすべて番号の順に解く条件（全科目・すべて・順番どおり。問題の詳細。PR 25） */
export function minorCategoryCriteria(question: { readonly subject: SubjectCode; readonly majorCategory: string; readonly minorCategory: string }): QuizCriteria {
  return quizCriteria({
    subjects: [],
    difficulties: [],
    status: 'all',
    order: 'sequential',
    limit: null,
    categories: [{ subject: question.subject, major: question.majorCategory, minor: question.minorCategory }],
  });
}

/** 出題条件（design.md 2.5）。作るときに確かめ、科目・難易度は重複を除いて決まった順に並べる */
export interface QuizCriteria {
  /** 空ならすべての科目（取り込んだもの） */
  readonly subjects: readonly SubjectCode[];
  /** 空ならすべての難易度 */
  readonly difficulties: readonly Difficulty[];
  readonly status: QuizStatus;
  readonly order: QuizOrder;
  /** 問題数（null はすべて） */
  readonly limit: number | null;
  /** 分野（科目と大分類）。空ならすべて。学習診断の提案から始めるとき（第3段階。PR 14） */
  readonly categories: readonly QuizCategory[];
  /** 出どころ（教材の問題・追加した問題。PR 17） */
  readonly source: QuizSource;
}

/** 出題条件を作るときの値（分野は省けば空、出どころは省けばすべて） */
export type QuizCriteriaParams = Omit<QuizCriteria, 'categories' | 'source'> & {
  readonly categories?: readonly QuizCategory[];
  readonly source?: QuizSource;
};

/** 出題条件を確かめて作る。合わなければ ValidationError */
export function quizCriteria(params: QuizCriteriaParams): QuizCriteria {
  for (const subject of params.subjects) {
    if (!isSubjectCode(subject)) throw new ValidationError('subjects', `科目コードが違います（${String(subject)}）`);
  }
  const categories = params.categories ?? [];
  for (const category of categories) {
    if (!isSubjectCode(category.subject)) throw new ValidationError('categories', `分野の科目コードが違います（${String(category.subject)}）`);
    if (typeof category.major !== 'string' || category.major.trim() === '') throw new ValidationError('categories', '分野の大分類が空です');
    if (category.minor !== undefined && (typeof category.minor !== 'string' || category.minor.trim() === '')) {
      throw new ValidationError('categories', '分野の小分類が空です');
    }
  }
  for (const difficulty of params.difficulties) {
    if (!isDifficulty(difficulty)) throw new ValidationError('difficulties', `難易度が違います（${String(difficulty)}）`);
  }
  if (!(QUIZ_STATUSES as readonly string[]).includes(params.status)) throw new ValidationError('status', `対象が違います（${String(params.status)}）`);
  if (!(QUIZ_ORDERS as readonly string[]).includes(params.order)) throw new ValidationError('order', `順番が違います（${String(params.order)}）`);
  const source = params.source ?? 'all';
  if (!(QUIZ_SOURCES as readonly string[]).includes(source)) throw new ValidationError('source', `出どころが違います（${String(source)}）`);
  if (params.limit !== null && (!Number.isInteger(params.limit) || params.limit < 1)) {
    throw new ValidationError('limit', `問題数は1以上の整数です（${params.limit}）`);
  }
  return Object.freeze({
    subjects: Object.freeze(SUBJECT_CODES.filter((s) => params.subjects.includes(s))),
    difficulties: Object.freeze(DIFFICULTIES.filter((d) => params.difficulties.includes(d))),
    status: params.status,
    order: params.order,
    limit: params.limit,
    categories: Object.freeze(uniqueCategories(categories)),
    source,
  });
}

/** 重複を除き、科目の順に並べる（同じ科目の中は渡した順） */
function uniqueCategories(categories: readonly QuizCategory[]): QuizCategory[] {
  const unique: QuizCategory[] = [];
  for (const category of categories) {
    if (unique.some((c) => isSameCategory(c, category))) continue;
    unique.push(
      Object.freeze(
        category.minor === undefined ? { subject: category.subject, major: category.major } : { subject: category.subject, major: category.major, minor: category.minor },
      ),
    );
  }
  return SUBJECT_CODES.flatMap((subject) => unique.filter((c) => c.subject === subject));
}

/**
 * ホームの「すぐに解く」の条件（design.md 2.5・5.3 S1）。上から順に、合うものを limit 問:
 * 1. 未回答があれば、全科目の未回答から、科目を混ぜて（科目ごとに続きの未回答から出る。PR 29）
 * 2. 未回答が無く、復習の日が来た問題があれば、それを科目を混ぜて（PR 18・PR 29）
 * 3. どちらも無く、学習診断の提案があれば、いちばん上の提案の条件（苦手な分野・間違いノート。PR 18）
 * 4. どれも無ければ、全科目からシャッフル
 */
export function quickStartCriteria(
  counts: { readonly unanswered: number; readonly due: number },
  recommended: QuizCriteria | null,
  limit: number,
): QuizCriteria {
  if (counts.unanswered > 0) return quizCriteria({ subjects: [], difficulties: [], status: 'unanswered', order: 'mixed', limit });
  if (counts.due > 0) return quizCriteria({ subjects: [], difficulties: [], status: 'due', order: 'mixed', limit });
  if (recommended !== null) return recommended;
  return quizCriteria({ subjects: [], difficulties: [], status: 'all', order: 'shuffled', limit });
}

/** 時間がかかった問題をすべて解く条件（全科目・順番どおり。学習診断の［n問を解く］。PR 21） */
export function slowQuestionsCriteria(): QuizCriteria {
  return quizCriteria({ subjects: [], difficulties: [], status: 'slow', order: 'sequential', limit: null });
}

/** 同じ誤りを繰り返した問題をすべて解く条件（全科目・順番どおり。学習診断の［n問を解く］。PR 22） */
export function repeatedMistakesCriteria(): QuizCriteria {
  return quizCriteria({ subjects: [], difficulties: [], status: 'repeated', order: 'sequential', limit: null });
}

/** 検索で当たった問題の演習の条件（S14。順番どおり。limit は出した数。PR 24） */
export function searchCriteria(limit: number): QuizCriteria {
  return quizCriteria({ subjects: [], difficulties: [], status: 'search', order: 'sequential', limit });
}

/** 今日のメニューの条件（全科目。復習の日が来た問題を先に、続けて未回答を。それぞれ科目を混ぜて、合わせて review + fresh 問） */
export function todayMenuCriteria(menu: TodayMenu): QuizCriteria {
  return quizCriteria({ subjects: [], difficulties: [], status: 'today', order: 'mixed', limit: menu.review + menu.fresh });
}

/**
 * 「5分だけ解く」の条件（全科目。復習の日が来た問題を先に、続けて未回答を、それぞれ科目を混ぜて。PR 31）。
 * limit は時間内に解ききれないだけ用意しておく数で、時間が来たところで終わる（QuizSession の timeBox）
 */
export function shortQuizCriteria(limit: number): QuizCriteria {
  return quizCriteria({ subjects: [], difficulties: [], status: 'short', order: 'mixed', limit });
}
