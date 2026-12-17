import type { ImportedPack } from '../../domain/question/ImportedPack';
import type { Question } from '../../domain/question/Question';
import { packCodeNumber, QuestionId } from '../../domain/question/QuestionId';
import { packConflicts } from '../../domain/question/questionPack';
import type { QuestionRepository } from '../../domain/question/QuestionRepository';
import { SUBJECT_CODES, type SubjectCode } from '../../domain/question/SubjectCode';
import type { Textbook } from '../../domain/question/Textbook';
import { ValidationError } from '../../domain/shared/errors';

/** 科目 → 番号の順（追加した問題は教材の問題の後に、記号 → 番号の順） */
export function sortQuestions(questions: Question[]): Question[] {
  return questions.sort((a, b) => QuestionId.compare(a.id, b.id));
}

/** 科目の順（GK01〜GK06） */
export function sortTextbooks(textbooks: Textbook[]): Textbook[] {
  const rank = (s: SubjectCode) => SUBJECT_CODES.indexOf(s);
  return textbooks.sort((a, b) => rank(a.subject) - rank(b.subject));
}

/** 記号の数字の順（T2 は T10 より前） */
export function sortPacks(packs: ImportedPack[]): ImportedPack[] {
  return packs.sort((a, b) => packCodeNumber(a.code) - packCodeNumber(b.code));
}

function assertUniqueIds(questions: readonly Question[]): void {
  if (new Set(questions.map((q) => q.id)).size !== questions.length) throw new ValidationError('questions', '同じ ID の問題が2つあります');
}

/** saveTextbook の引数の確かめ（教材の問題で、科目は冊の科目と同じ。同じ ID が2つ無い） */
export function assertTextbookQuestions(...[textbook, questions]: Parameters<QuestionRepository['saveTextbook']>): void {
  if (questions.some((q) => q.source !== 'textbook')) throw new ValidationError('questions', '教材の問題ではない問題があります');
  if (questions.some((q) => q.subject !== textbook.subject)) throw new ValidationError('questions', '冊と違う科目の問題があります');
  assertUniqueIds(questions);
}

/** savePack の引数の確かめ（追加した問題で、ID はファイルの記号で始まる。同じ ID が2つ無い） */
export function assertPackQuestions(...[pack, questions]: Parameters<QuestionRepository['savePack']>): void {
  if (questions.some((q) => q.source !== 'added' || QuestionId.codeOf(q.id) !== pack.code)) {
    throw new ValidationError('questions', `記号 ${pack.code} の追加した問題ではない問題があります`);
  }
  assertUniqueIds(questions);
}

/** 取り込み済みのファイルと記号が重なれば ValidationError（design.md 4.8） */
export function assertNoPackConflict(pack: ImportedPack, stored: readonly ImportedPack[]): void {
  const [conflict] = packConflicts(pack.packId, pack.code, stored);
  if (conflict === undefined) return;
  throw new ValidationError(
    'code',
    conflict.kind === 'code-in-use' ? `記号 ${pack.code} はほかの追加問題ファイルが使っています` : `このファイルは記号 ${conflict.code} で取り込み済みです`,
  );
}
