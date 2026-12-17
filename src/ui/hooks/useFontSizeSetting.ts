import { useLayoutEffect, useSyncExternalStore } from 'react';
import { useServices } from '../ServiceContext';

/**
 * 設定の文字の大きさ（標準・大・特大）を html の data-font-size に反映する（tokens.css が rem の基準を変える。design.md 5.4）。
 * 描画の前に反映して、標準の大きさで一瞬出てから大きくなるのを避ける
 */
export function useFontSizeSetting(): void {
  const { settings } = useServices();
  const fontSize = useSyncExternalStore(
    (listener) => settings.subscribe(listener),
    () => settings.get().fontSize,
  );
  useLayoutEffect(() => {
    document.documentElement.dataset.fontSize = fontSize;
  }, [fontSize]);
}
