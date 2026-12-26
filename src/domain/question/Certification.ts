import { packCodeLetter, QuestionId } from './QuestionId';
import { SG_SUBJECT_CODES, TEXTBOOK_SUBJECT_CODES, type SubjectCode } from './SubjectCode';

/**
 * 勉強する資格（design.md 2.2。PR 35）。`g-kentei` は G検定、`sg` は情報セキュリティマネジメント試験。
 * 問題・学習記録・演習・模試・試験日は資格ごとに分けて持つ（design.md 3.2・3.5）。名前・模試の長さなどは src/config/certifications.ts
 */
export const CERTIFICATION_CODES = ['g-kentei', 'sg'] as const;

export type CertificationCode = (typeof CERTIFICATION_CODES)[number];

export const DEFAULT_CERTIFICATION: CertificationCode = 'g-kentei';

export function isCertificationCode(value: unknown): value is CertificationCode {
  return typeof value === 'string' && (CERTIFICATION_CODES as readonly string[]).includes(value);
}

/** その資格の科目（決まった順） */
export function subjectsOf(certification: CertificationCode): readonly SubjectCode[] {
  return certification === 'sg' ? SG_SUBJECT_CODES : TEXTBOOK_SUBJECT_CODES;
}

/** 追加問題ファイルの記号（`T1`・`S1`）の資格 */
export function certificationOfPackCode(code: string): CertificationCode {
  return packCodeLetter(code) === 'S' ? 'sg' : 'g-kentei';
}

/** 問題 ID の資格（教材の問題と `T1-0001` は G検定、`S1-0001` は情報セキュリティマネジメント試験） */
export function certificationOfQuestion(id: QuestionId): CertificationCode {
  return QuestionId.isAdded(id) ? certificationOfPackCode(QuestionId.codeOf(id)) : 'g-kentei';
}
