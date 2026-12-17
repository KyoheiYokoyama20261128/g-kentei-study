import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './ui/styles/index.css';

// 新しい版の読み込み直し・保存領域の永続化・エラーの画面は PR 2、IndexedDB を開く処理と組み立て（composition.ts）は
// PR 5 で足す（design.md 6.2・7章）
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
