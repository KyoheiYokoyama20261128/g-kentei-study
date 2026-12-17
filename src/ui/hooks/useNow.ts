import { useEffect, useState } from 'react';
import { useServices } from '../ServiceContext';
import { msUntilNextLocalMidnight } from './msUntilNextLocalMidnight';

/** 0時ちょうどだと端末の時計のずれで「まだ昨日」になることがあるので少し遅らせる */
const MIDNIGHT_MARGIN_MS = 1000;

/**
 * 「今日」の判定（試験までの日数・今日の目標。design.md 2.4）に使う現在時刻（mochimono-check から。design.md 6.2）。
 * アプリが前面に戻ったとき（visibilitychange / pageshow / focus）と、次の端末ローカルの0時に更新する。
 * 時計を刻み続けはしない（表示は日の単位でしか変わらないため）
 */
export function useNow(): Date {
  const { clock } = useServices();
  const [now, setNow] = useState(() => clock.now());

  // 次の0時に更新（更新されるたびに次を予約し直す）
  useEffect(() => {
    const timer = window.setTimeout(() => setNow(clock.now()), msUntilNextLocalMidnight(now) + MIDNIGHT_MARGIN_MS);
    return () => window.clearTimeout(timer);
  }, [clock, now]);

  // ホーム画面からの復帰・タブの切り替えで更新（iOS はバックグラウンド中のタイマーが止まる）
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') setNow(clock.now());
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [clock]);

  return now;
}
