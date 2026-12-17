import { defineConfig } from '@playwright/test';

/**
 * 画面を通しで確かめるテスト（design.md 7.1）。`npm run e2e` で開発サーバーを立ち上げて Chromium で動かす。
 * PDF の読み取りは架空の教材に差し替え（VITE_FAKE_PDF=1）、外部には接続しない（e2e/support.ts）。
 * 本番ビルドでのオフラインの確認（vite preview の project）は仕上げの PR で足す
 */
const PORT = 5184;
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

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { ...phone, baseURL: `http://localhost:${PORT}${BASE}`, trace: 'off', screenshot: 'only-on-failure' },
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}${BASE}`,
    env: { VITE_FAKE_PDF: '1' },
    reuseExistingServer: !process.env.CI,
  },
});
