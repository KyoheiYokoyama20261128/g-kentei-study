import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import type { PdfReader } from './application/import/PdfReader';
import { createServicesByCertification } from './composition';
import { requestPersistentStorage } from './infrastructure/persistentStorage';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import { installStaleVersionReload } from './ui/staleVersion';
import './ui/styles/index.css';

// 新しい版の公開で古い版の分割ファイルが無くなっていたら、一度だけ読み込み直す（design.md 5.5）。最初に入れる
installStaleVersionReload(window);

// データが消されにくくなるよう永続化を頼む（対応していなければ何もしない）。結果は設定の画面に出す
const persistentStorage = requestPersistentStorage(typeof navigator === 'undefined' ? undefined : navigator.storage);

// 開発サーバーで VITE_FAKE_PDF=1 なら、PDF の読み取りを架空の教材に差し替える（design.md 7.1）。
// 本番ビルドでは import.meta.env.DEV が false になり、この分岐ごと（架空の教材も）消える
const pdfReaderPromise: Promise<PdfReader | undefined> =
  import.meta.env.DEV && import.meta.env.VITE_FAKE_PDF === '1'
    ? import('./dev/FakePdfReader').then((m) => new m.FakePdfReader())
    : Promise.resolve(undefined);

void pdfReaderPromise.then((pdfReader) => {
  const services = createServicesByCertification({ pdfReader, persistentStorage });
  // 設定の文字の大きさは最初の描画の前に反映する（取り込み・設定の画面を直接開いたときの読み込みの間も。App の中でも追う）
  document.documentElement.dataset.fontSize = services.of(services.initial).settings.get().fontSize;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App services={services} />
      </ErrorBoundary>
    </StrictMode>,
  );
});
