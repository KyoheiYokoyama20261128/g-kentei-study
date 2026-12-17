// アイコンの PNG を SVG（public/icons/icon.svg・icon-maskable.svg）から作り直す。
//
//   node scripts/render-icons.mjs
//
// アイコンを変えたときだけ手元で動かし、できた PNG をコミットする（ビルド・CI では動かさない）。
// Playwright の Chromium で描く（npx playwright install chromium が済んでいること）
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const ICONS = [
  // 丸みのある形（ブラウザのタブ・Android の通常のアイコン）
  { source: 'icon.svg', output: 'icon-192.png', size: 192 },
  { source: 'icon.svg', output: 'icon-512.png', size: 512 },
  { source: 'icon.svg', output: 'favicon-48.png', size: 48 },
  // 四角いまま（端末が自分で角を丸める。maskable は中央の 80% に絵を収めてある）
  { source: 'icon-maskable.svg', output: 'maskable-512.png', size: 512 },
  { source: 'icon-maskable.svg', output: 'apple-touch-icon-180.png', size: 180 },
];

const dir = new URL('../public/icons/', import.meta.url);
const browser = await chromium.launch();
try {
  for (const { source, output, size } of ICONS) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    const svg = readFileSync(new URL(source, dir), 'utf8');
    await page.setContent(
      `<html><body style="margin:0;background:transparent"><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${size}" height="${size}" style="display:block"></body></html>`,
    );
    await page.locator('img').screenshot({ path: new URL(output, dir).pathname, omitBackground: true });
    await page.close();
    console.log(`${output}（${size}px）`);
  }
} finally {
  await browser.close();
}
