import { defineConfig } from '@playwright/test';

/**
 * 画面を通しで確かめるテスト（design.md 7.1）。`npm run e2e` で Chromium で動かす。外部には接続しない（e2e/support.ts）。
 * - dev: 開発サーバー。PDF の読み取りを架空の教材に差し替える（VITE_FAKE_PDF=1）
 * - preview: 本番ビルド（vite preview）。Service Worker が動くので、オフラインで開き直して解けることを確かめる
 *   （e2e/offline.spec.ts）。PDF はテストの中で架空の教材から作り、本物の pdf.js で読む
 */
const DEV_PORT = 5184;
const PREVIEW_PORT = 5186;
const BASE = '/g-kentei-study/';

// iPhone の画面の大きさ（ブラウザは CI に入れやすい Chromium）
const phone = {
  browserName: 'chromium' as const,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  locale: 'ja-JP',
  timezoneId: 'Asia/Tokyo',
};

const OFFLINE_SPECS = /offline\.spec\.ts$/;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { ...phone, trace: 'off', screenshot: 'only-on-failure' },
  projects: [
    { name: 'dev', testIgnore: OFFLINE_SPECS, use: { baseURL: `http://localhost:${DEV_PORT}${BASE}` } },
    { name: 'preview', testMatch: OFFLINE_SPECS, use: { baseURL: `http://localhost:${PREVIEW_PORT}${BASE}` } },
  ],
  webServer: [
    {
      command: `npx vite --port ${DEV_PORT} --strictPort`,
      url: `http://localhost:${DEV_PORT}${BASE}`,
      env: { VITE_FAKE_PDF: '1' },
      reuseExistingServer: !process.env.CI,
    },
    {
      // 型チェックは npm run build・CI で済んでいるので、ここではビルドだけ（毎回作り直して、古い dist を使わない）
      command: `npx vite build && npx vite preview --port ${PREVIEW_PORT} --strictPort`,
      url: `http://localhost:${PREVIEW_PORT}${BASE}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
