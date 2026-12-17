/**
 * 細い進み具合の棒（数は別に文字で出すので、読み上げでは飛ばす）。
 * <summary> の中（学習診断の科目の行）にも置けるよう span で作る（見た目は CSS でブロックにする）
 */
export function ProgressBar({ value, max }: { value: number; max: number }) {
  const ratio = max === 0 ? 0 : Math.min(1, Math.max(0, value / max));
  return (
    <span className="progress-bar" aria-hidden="true">
      <span className="progress-bar__fill" style={{ width: `${ratio * 100}%` }} />
    </span>
  );
}
