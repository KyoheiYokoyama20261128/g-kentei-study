/** 科目コード（教材の冊）。科目名は表示用の設定（src/config/subjects.ts）に持つ */
export const SUBJECT_CODES = ['GK01', 'GK02', 'GK03', 'GK04', 'GK05', 'GK06'] as const;

export type SubjectCode = (typeof SUBJECT_CODES)[number];

export function isSubjectCode(text: string): text is SubjectCode {
  return (SUBJECT_CODES as readonly string[]).includes(text);
}
