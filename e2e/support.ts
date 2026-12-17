import type { Page } from '@playwright/test';

/**
 * 通しのテストの共通の準備（design.md 7.1）。
 * - 時刻: 2026-12-10(木) 20:00（日本時間）に固定する
 * - 通信: 開発サーバー（localhost）以外への通信はすべて止める（テストで外部のサービスに接続しない。CLAUDE.md）
 * 架空の教材の取り込みの手順は、取り込みの画面（PR 6）で足す
 */
export const NOW = new Date('2026-12-10T20:00:00+09:00');

export async function setUp(page: Page): Promise<void> {
  await page.clock.setFixedTime(NOW);
  await page.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  );
}
