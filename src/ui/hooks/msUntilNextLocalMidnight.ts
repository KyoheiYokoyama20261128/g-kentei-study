/** `now` から次の端末ローカルの hour 時ちょうどまでのミリ秒（hour 時ちょうどなら翌日のその時刻まで） */
export function msUntilNextLocalHour(now: Date, hour: number): number {
  let next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, 0, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, hour, 0, 0, 0);
  }
  return next.getTime() - now.getTime();
}

/** `now` から次の端末ローカルの0時までのミリ秒（0時ちょうどなら翌日の0時まで） */
export function msUntilNextLocalMidnight(now: Date): number {
  return msUntilNextLocalHour(now, 0);
}

