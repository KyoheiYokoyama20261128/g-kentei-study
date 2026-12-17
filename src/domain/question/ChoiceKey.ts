/**
 * 選択肢の記号（教材の記号）。a〜d が教材のア〜エに対応する。
 * 記録・解説の対応づけは常にこれで行い、シャッフルした表示の記号（ChoiceOrder）とは分ける（design.md 2.1）
 */
export const CHOICE_KEYS = ['a', 'b', 'c', 'd'] as const;

export type ChoiceKey = (typeof CHOICE_KEYS)[number];

/** 教材の記号の文字（a〜d の順） */
export const CHOICE_LABELS = ['ア', 'イ', 'ウ', 'エ'] as const;

export type ChoiceLabel = (typeof CHOICE_LABELS)[number];

export function isChoiceKey(value: string): value is ChoiceKey {
  return (CHOICE_KEYS as readonly string[]).includes(value);
}

/** 'ア' → 'a'。ア〜エでなければ null */
export function choiceKeyFromLabel(label: string): ChoiceKey | null {
  const index = (CHOICE_LABELS as readonly string[]).indexOf(label);
  return index < 0 ? null : (CHOICE_KEYS[index] ?? null);
}

/** 'a' → 'ア'（教材の記号） */
export function labelOfChoiceKey(key: ChoiceKey): ChoiceLabel {
  return CHOICE_LABELS[CHOICE_KEYS.indexOf(key)] as ChoiceLabel;
}
