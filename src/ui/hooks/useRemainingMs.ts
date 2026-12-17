import { useEffect, useState } from 'react';
import { useServices } from '../ServiceContext';

/** 表示を更新する間隔（残り時間は秒の単位で出す） */
const TICK_MS = 1000;

/**
 * 締め切りまでの残り時間（模試。design.md 5.3 S10）。1秒ごとと、アプリが前面に戻ったとき（visibilitychange・pageshow・focus）に取り直す。
 * 時計は止めないので、裏に回っていた分も減る（iOS は裏でタイマーが止まるため、戻ったときに取り直す）。deadline が null なら null
 */
export function useRemainingMs(deadline: Date | null): number | null {
  const { clock } = useServices();
  const deadlineMs = deadline?.getTime() ?? null;
  const [now, setNow] = useState(() => clock.now().getTime());

  useEffect(() => {
    if (deadlineMs === null) return;
    const refresh = () => setNow(clock.now().getTime());
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    refresh();
    const timer = window.setInterval(refresh, TICK_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [clock, deadlineMs]);

  return deadlineMs === null ? null : Math.max(0, deadlineMs - now);
}
