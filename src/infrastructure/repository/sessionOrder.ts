/** 演習・模試に共通の、並べ方に使う形 */
interface Ordered {
  readonly id: string;
  readonly updatedAt: Date;
  readonly finishedAt: Date | null;
  isFinished(): boolean;
}

/** 途中の演習・模試（複数あれば最後に更新したもの）。IndexedDb・InMemory で同じ決め方にする */
export function latestActive<T extends Ordered>(sessions: readonly T[]): T | null {
  let latest: T | null = null;
  for (const session of sessions) {
    if (session.isFinished()) continue;
    if (latest === null || session.updatedAt.getTime() > latest.updatedAt.getTime()) latest = session;
  }
  return latest;
}

/** 終わったもの（終わった日時の新しい順。同じ日時なら ID の順） */
export function finishedNewestFirst<T extends Ordered>(sessions: readonly T[]): T[] {
  return sessions
    .filter((s) => s.finishedAt !== null)
    .sort((a, b) => b.finishedAt!.getTime() - a.finishedAt!.getTime() || (a.id < b.id ? -1 : 1));
}

/** 整理で消す演習の ID（終わった演習のうち、終わった日時の新しい順に keep 件より後ろ） */
export function sessionsToPrune(sessions: readonly Ordered[], keep: number): string[] {
  return finishedNewestFirst(sessions)
    .slice(Math.max(0, keep))
    .map((s) => s.id);
}
