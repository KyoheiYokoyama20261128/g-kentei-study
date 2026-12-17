/**
 * 所要時間の計測（問題を表示してから選ぶまで。アプリが裏に回っていた時間は除く。design.md 5.3 S3）。
 * 時刻は引数で受け取る（テストで決まった時刻を渡せるように）
 */
export class ElapsedTimer {
  private accumulated = 0;
  private runningSince: number | null;

  constructor(now: number, visible = true) {
    this.runningSince = visible ? now : null;
  }

  /** 裏に回った（visibilitychange で hidden） */
  pause(now: number): void {
    if (this.runningSince === null) return;
    this.accumulated += Math.max(0, now - this.runningSince);
    this.runningSince = null;
  }

  /** 表に戻った */
  resume(now: number): void {
    if (this.runningSince === null) this.runningSince = now;
  }

  elapsed(now: number): number {
    return this.accumulated + (this.runningSince === null ? 0 : Math.max(0, now - this.runningSince));
  }
}
