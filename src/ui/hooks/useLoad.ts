import { useEffect, useState } from 'react';
import type { LoadState } from './useTextbooks';

/**
 * load の結果を読み込み、subscribe の通知（保存・別のタブでの変更）を受けるたびに読み直す。
 * deps が変わったら読み直す。ID ごとの画面は、ID が変わったら前の ID の内容を出さないよう、ID を key にして作り直すこと
 */
export function useLoad<T>(load: () => Promise<T>, subscribe: (listener: () => void) => () => void, deps: readonly unknown[]): LoadState<T> {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    let generation = 0;
    const reload = () => {
      const current = ++generation;
      load().then(
        (data) => {
          if (active && current === generation) setState({ status: 'ready', data });
        },
        (error: unknown) => {
          if (active && current === generation) setState({ status: 'error', error });
        },
      );
    };
    reload();
    const unsubscribe = subscribe(reload);
    return () => {
      active = false;
      unsubscribe();
    };
    // load・subscribe は毎回作り直される関数なので、読み直しのきっかけは deps だけにする
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}
