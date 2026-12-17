/** 難易度（教材の「基礎」「標準」「応用」）。画面の名前は ui/format で付ける */
export const DIFFICULTIES = ['basic', 'standard', 'advanced'] as const;

export type Difficulty = (typeof DIFFICULTIES)[number];

const BY_LABEL: Readonly<Record<string, Difficulty>> = { 基礎: 'basic', 標準: 'standard', 応用: 'advanced' };

/** 教材の文字（基礎・標準・応用）から。ほかの文字なら null */
export function difficultyFromLabel(label: string): Difficulty | null {
  return BY_LABEL[label.trim()] ?? null;
}

export function isDifficulty(value: string): value is Difficulty {
  return (DIFFICULTIES as readonly string[]).includes(value);
}
