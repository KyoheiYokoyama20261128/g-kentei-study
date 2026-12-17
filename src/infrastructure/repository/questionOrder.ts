import type { Question } from '../../domain/question/Question';
import { QuestionId } from '../../domain/question/QuestionId';
import type { QuestionRepository } from '../../domain/question/QuestionRepository';
import { SUBJECT_CODES, type SubjectCode } from '../../domain/question/SubjectCode';
import type { Textbook } from '../../domain/question/Textbook';
import { ValidationError } from '../../domain/shared/errors';

/** 科目 → 番号の順 */
export function sortQuestions(questions: Question[]): Question[] {
  return questions.sort((a, b) => QuestionId.compare(a.id, b.id));
}

/** 科目の順（GK01〜GK06） */
export function sortTextbooks(textbooks: Textbook[]): Textbook[] {
  const rank = (s: SubjectCode) => SUBJECT_CODES.indexOf(s);
  return textbooks.sort((a, b) => rank(a.subject) - rank(b.subject));
}

/** saveTextbook の引数の確かめ（問題の科目は冊の科目と同じ。同じ ID が2つ無い） */
export function assertTextbookQuestions(...[textbook, questions]: Parameters<QuestionRepository['saveTextbook']>): void {
  if (questions.some((q) => q.subject !== textbook.subject)) throw new ValidationError('questions', '冊と違う科目の問題があります');
  if (new Set(questions.map((q) => q.id)).size !== questions.length) throw new ValidationError('questions', '同じ ID の問題が2つあります');
}
