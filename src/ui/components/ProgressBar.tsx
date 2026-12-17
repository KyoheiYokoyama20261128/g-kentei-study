/** 細い進み具合の棒（数は別に文字で出すので、読み上げでは飛ばす） */
export function ProgressBar({ value, max }: { value: number; max: number }) {
  const ratio = max === 0 ? 0 : Math.min(1, Math.max(0, value / max));
  return (
    <div className="progress-bar" aria-hidden="true">
      <div className="progress-bar__fill" style={{ width: `${ratio * 100}%` }} />
    </div>
  );
}
