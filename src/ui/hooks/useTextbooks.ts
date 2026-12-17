import { useEffect, useState } from 'react';
import type { Textbook } from '../../domain/question/Textbook';
import { useServices } from '../ServiceContext';

export type LoadState<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; error: unknown };

/**
 * 取り込んだ冊の一覧を読み込み、変更の通知（保存・削除・別のタブでの変更）を受けるたびに読み直す
 * （mochimono-check の useChecklists と同じ形。保存した側が自分で取り直す必要はない）
 */
export function useTextbooks(): LoadState<Textbook[]> {
  const { textbookImport } = useServices();
  const [state, setState] = useState<LoadState<Textbook[]>>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    let generation = 0;
    const load = () => {
      const current = ++generation;
      textbookImport.listTextbooks().then(
        (data) => {
          if (active && current === generation) setState({ status: 'ready', data });
        },
        (error: unknown) => {
          if (active && current === generation) setState({ status: 'error', error });
        },
      );
    };
    load();
    const unsubscribe = textbookImport.subscribe(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [textbookImport]);

  return state;
}
