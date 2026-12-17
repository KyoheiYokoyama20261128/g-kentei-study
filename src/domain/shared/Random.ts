/** 乱数（0 以上 1 未満）。本番は MathRandom、テストは決まった乱数（SeededRandom）を渡す（design.md 2.5） */
export interface Random {
  next(): number;
}

/** 並べ替えた新しい配列を返す（Fisher–Yates。元の配列は変えない） */
export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random.next() * (i + 1)));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}
