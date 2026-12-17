import { DEFAULT_QUESTION_COUNT, QUESTION_COUNT_OPTIONS } from '../../config/quiz';
import { isSubjectCode, type SubjectCode } from '../../domain/question/SubjectCode';
import { quizCriteria, type QuizCriteria } from '../../domain/quiz/QuizCriteria';

/** 出題条件（S2）を初めて開いたときの条件（全科目・すべて・順番どおり・10問） */
const FIRST_SETUP: QuizCriteria = quizCriteria({ subjects: [], difficulties: [], status: 'all', order: 'sequential', limit: DEFAULT_QUESTION_COUNT });

/**
 * 出題条件（S2）の初期値（design.md 5.3 S2）: 前回選んだ条件（設定の lastCriteria）。科目のカードから来た（?subject=GK02）なら
 * 科目だけその科目にする。取り込んでいない科目は選べないので外す（外して空になれば全科目）。問題数が選択肢に無ければ既定の数
 */
export function initialSetup(last: QuizCriteria | null, subjectParam: string | null, imported: readonly SubjectCode[]): QuizCriteria {
  const base = last ?? FIRST_SETUP;
  const subjects =
    subjectParam !== null && isSubjectCode(subjectParam) && imported.includes(subjectParam)
      ? [subjectParam]
      : base.subjects.filter((s) => imported.includes(s));
  const limit = QUESTION_COUNT_OPTIONS.includes(base.limit) ? base.limit : DEFAULT_QUESTION_COUNT;
  // 分野（学習診断から始めるときだけ）は出題条件の画面では選べないので、持ち込まない
  return quizCriteria({ ...base, subjects, limit, categories: [] });
}

/** チップを押したときの選び直し（選んでいれば外し、選んでいなければ足す。並びは quizCriteria が決まった順にする） */
export function toggled<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}
