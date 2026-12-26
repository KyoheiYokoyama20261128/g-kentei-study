import type { SubjectCode } from '../domain/question/SubjectCode';

/** 科目コードと科目名（GK は要件の一覧、SG は PR 35 で決めた分け方。画面の表示だけに使う） */
export const SUBJECT_NAMES: Readonly<Record<SubjectCode, string>> = {
  GK01: '人工知能の基礎・歴史・動向',
  GK02: '機械学習・数理統計',
  GK03: 'ディープラーニング基礎・要素技術',
  GK04: 'ディープラーニング応用・生成AI',
  GK05: 'AIの社会実装・プロジェクト',
  GK06: 'AI関連法規・倫理・ガバナンス',
  SG01: '情報セキュリティの考え方と攻撃',
  SG02: '情報セキュリティ管理',
  SG03: '情報セキュリティ対策と技術',
  SG04: '法務',
  SG05: '関連分野（IT・マネジメント・経営）',
  SG06: '科目B 事例問題',
};

/** 科目の短い名前（出題条件のチップ・「続きから」のカードなど、狭いところ。design.md 2.2） */
export const SUBJECT_SHORT_NAMES: Readonly<Record<SubjectCode, string>> = {
  GK01: '基礎・歴史',
  GK02: '機械学習',
  GK03: 'DL基礎',
  GK04: 'DL応用',
  GK05: '社会実装',
  GK06: '法規・倫理',
  SG01: '考え方・攻撃',
  SG02: '管理',
  SG03: '対策・技術',
  SG04: '法務',
  SG05: '関連分野',
  SG06: '科目B',
};
