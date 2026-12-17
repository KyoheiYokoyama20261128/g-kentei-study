/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { defineConfig, type UserConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages のサブパス（https://<user>.github.io/g-kentei-study/）
const BASE = '/g-kentei-study/';

// PWA（vite-plugin-pwa）は PR 2、pdf.js の補助ファイルを pdfjs/ に置くプラグインは PR 4 で足す（design.md 6.2・7章）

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
  plugins: [react()],
  test: {
    // 「今日」の判定を日本時間で確かめる（CLAUDE.md テスト方針）
    env: { TZ: 'Asia/Tokyo' },
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'scripts/**/*.test.ts'],
  },
} satisfies UserConfig;

export default defineConfig(config);
