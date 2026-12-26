/** G検定の科目コード（教材の PDF の冊と同じ）。科目名は表示用の設定（src/config/subjects.ts）に持つ */
export const TEXTBOOK_SUBJECT_CODES = ['GK01', 'GK02', 'GK03', 'GK04', 'GK05', 'GK06'] as const;

/** 情報セキュリティマネジメント試験の科目コード（このアプリで決めた分け方。SG06 が科目B。design.md 2.2。PR 35） */
export const SG_SUBJECT_CODES = ['SG01', 'SG02', 'SG03', 'SG04', 'SG05', 'SG06'] as const;

/** すべての資格の科目コード（並びの順を決めるのに使う。画面の一覧には `subjectsOf` を使う） */
export const SUBJECT_CODES = [...TEXTBOOK_SUBJECT_CODES, ...SG_SUBJECT_CODES] as const;

export type SubjectCode = (typeof SUBJECT_CODES)[number];

export function isSubjectCode(text: string): text is SubjectCode {
  return (SUBJECT_CODES as readonly string[]).includes(text);
}

/** 教材の PDF の冊になる科目か（G検定の科目） */
export function isTextbookSubject(text: string): boolean {
  return (TEXTBOOK_SUBJECT_CODES as readonly string[]).includes(text);
}
