import { subjectsOf, type CertificationCode } from './Certification';
import type { Question } from './Question';
import type { SubjectCode } from './SubjectCode';
import type { Textbook } from './Textbook';

/** 解ける問題のある科目（ホームの科目のカード・出題条件の科目。design.md 2.2。PR 35） */
export interface ImportedSubject {
  readonly subject: SubjectCode;
  readonly questionCount: number;
  /** 取り込みのときに読めなかった問題の数（教材の冊だけ。追加した問題の科目では 0） */
  readonly problemCount: number;
}

/**
 * 取り込んだ科目（科目の順）。G検定は教材の PDF の冊で決める（追加した問題だけの科目は「未取り込み」のまま。design.md 4.8）。
 * 情報セキュリティマネジメント試験は PDF の冊が無いので、追加した問題のある科目で決める
 */
export function importedSubjects(certification: CertificationCode, textbooks: readonly Textbook[], questions: readonly Question[]): ImportedSubject[] {
  if (certification === 'g-kentei') {
    return textbooks.map((t) => ({ subject: t.subject, questionCount: t.questionCount, problemCount: t.problemCount }));
  }
  return subjectsOf(certification).flatMap((subject) => {
    const questionCount = questions.filter((q) => q.subject === subject).length;
    return questionCount === 0 ? [] : [{ subject, questionCount, problemCount: 0 }];
  });
}
