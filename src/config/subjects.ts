import type { SubjectCode } from '../domain/question/SubjectCode';

/** 科目コードと科目名（要件の一覧。画面の表示だけに使う） */
export const SUBJECT_NAMES: Readonly<Record<SubjectCode, string>> = {
  GK01: '人工知能の基礎・歴史・動向',
  GK02: '機械学習・数理統計',
  GK03: 'ディープラーニング基礎・要素技術',
  GK04: 'ディープラーニング応用・生成AI',
  GK05: 'AIの社会実装・プロジェクト',
  GK06: 'AI関連法規・倫理・ガバナンス',
};

/** 科目の短い名前（出題条件のチップ・「続きから」のカードなど、狭いところ。design.md 2.2） */
export const SUBJECT_SHORT_NAMES: Readonly<Record<SubjectCode, string>> = {
  GK01: '基礎・歴史',
  GK02: '機械学習',
  GK03: 'DL基礎',
  GK04: 'DL応用',
  GK05: '社会実装',
  GK06: '法規・倫理',
};
