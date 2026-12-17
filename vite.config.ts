/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { defineConfig, type UserConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages のサブパス（https://<user>.github.io/g-kentei-study/）
const BASE = '/g-kentei-study/';
/** アプリの色（ヘッダー・アイコンの背景。src/ui/styles/tokens.css の --color-header と同じ） */
const THEME_COLOR = '#2d5aa0';

// pdf.js の補助ファイルを pdfjs/ に置くプラグインは PR 4 で足す（design.md 6.2・7章）

/** エラーの画面の「詳しい内容」に出すアプリの版（コミットの短い ID。design.md 5.5）。GitHub Actions では GITHUB_SHA */
function buildId(): string {
  const sha = process.env.GITHUB_SHA?.trim();
  if (sha) return sha.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'local';
  } catch {
    return 'local';
  }
}

const config = {
  base: BASE,
  define: { __APP_BUILD_ID__: JSON.stringify(buildId()) },
  plugins: [
    react(),
    VitePWA({
      // 新しい版を公開したら、次に開いたときに自動で切り替える。問題と記録は IndexedDB にあり、回答は答えるたびに
      // 保存しているので、切り替えで失われない（design.md 5.5）
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      // アイコン・manifest は下の globPatterns でキャッシュに入るので、二重に入れない
      includeManifestIcons: false,
      manifest: {
        name: 'G検定 学習',
        short_name: 'G検定',
        description: 'G検定の問題演習（教材の PDF をこの端末の中で取り込んで使う）',
        lang: 'ja',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'portrait',
        theme_color: THEME_COLOR,
        background_color: '#f5f7fa',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 同じ github.io のドメインの mochimono-check とキャッシュの名前が混ざらないように（design.md 3.6）
        cacheId: 'g-kentei-study',
        // オフラインでも起動できるよう、ビルド成果物をすべてキャッシュする（manifest はプラグインが自分で入れる）
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        // pdf.js（取り込みでだけ使う。大きい）はキャッシュしない。取り込みはオンラインが前提（design.md 4.1）
        globIgnores: ['pdfjs/**', 'assets/pdf.worker*', 'assets/pdf-*'],
        navigateFallback: `${BASE}index.html`,
        // 古いキャッシュの片付けは自分の範囲（scope /g-kentei-study/）のキャッシュだけ。mochimono-check のは消さない
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    // 「今日」の判定を日本時間で確かめる（CLAUDE.md テスト方針）
    env: { TZ: 'Asia/Tokyo' },
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'scripts/**/*.test.ts'],
    // tokens.css の色の濃さを確かめるテスト（src/ui/styles/tokens.test.ts）が ?raw で中身を読めるように
    css: { include: [/\/src\/ui\/styles\/tokens\.css/] },
  },
} satisfies UserConfig;

export default defineConfig(config);
