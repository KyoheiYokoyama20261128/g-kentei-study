import { useCallback, useEffect, useRef } from 'react';
import { ElapsedTimer } from './elapsedTimer';

const now = () => performance.now();
const isVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

/**
 * 問題を表示してからの所要時間を返す関数（key が変わったら数え直す。再開したときは表示し直した時点から）。
 * アプリが裏に回っていた時間は除く（visibilitychange。design.md 5.3 S3）
 */
export function useElapsed(key: string | null): () => number {
  const timer = useRef<ElapsedTimer | null>(null);

  useEffect(() => {
    timer.current = key === null ? null : new ElapsedTimer(now(), isVisible());
  }, [key]);

  useEffect(() => {
    const onVisibility = () => {
      if (isVisible()) timer.current?.resume(now());
      else timer.current?.pause(now());
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return useCallback(() => timer.current?.elapsed(now()) ?? 0, []);
}
