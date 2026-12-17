import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { requestPersistentStorage } from './infrastructure/persistentStorage';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import { installStaleVersionReload } from './ui/staleVersion';
import './ui/styles/index.css';

// 新しい版の公開で古い版の分割ファイルが無くなっていたら、一度だけ読み込み直す（design.md 5.5）。最初に入れる
installStaleVersionReload(window);

// データが消されにくくなるよう永続化を頼む（対応していなければ何もしない。結果は設定の画面に出す: PR 6）
void requestPersistentStorage(typeof navigator === 'undefined' ? undefined : navigator.storage);

// IndexedDB を開く処理（新しい版のデータ・保存領域が使えないときの画面）と組み立て（composition.ts）は PR 5 で足す
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
