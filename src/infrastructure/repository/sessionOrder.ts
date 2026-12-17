import type { QuizSession } from '../../domain/quiz/QuizSession';

/** 途中の演習（複数あれば最後に更新したもの）。IndexedDb・InMemory で同じ決め方にする */
export function latestActive(sessions: readonly QuizSession[]): QuizSession | null {
  let latest: QuizSession | null = null;
  for (const session of sessions) {
    if (session.isFinished()) continue;
    if (latest === null || session.updatedAt.getTime() > latest.updatedAt.getTime()) latest = session;
  }
  return latest;
}

/** 整理で消す演習の ID（終わった演習のうち、終わった日時の新しい順に keep 件より後ろ） */
export function sessionsToPrune(sessions: readonly QuizSession[], keep: number): string[] {
  return sessions
    .filter((s) => s.finishedAt !== null)
    .sort((a, b) => b.finishedAt!.getTime() - a.finishedAt!.getTime() || (a.id < b.id ? -1 : 1))
    .slice(Math.max(0, keep))
    .map((s) => s.id);
}
