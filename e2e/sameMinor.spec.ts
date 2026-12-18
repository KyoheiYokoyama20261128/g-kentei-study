import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, setUp } from './support';

/**
 * 同じ小分類を続けて解く（PR 25。design.md 7.1）の通しのテスト。架空の教材（1冊150問）だけを使う。
 * 架空の教材の小分類は大分類ごとに18で、0001 と 0019 が「架空の小分類A-1」、0013 は1問だけの小分類（src/testing/fictionalTextbook.ts）
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
});

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const section = (page: Page) => page.getByRole('region', { name: '同じ小分類' });

test('問題の詳細から、同じ小分類の問題をすべて番号の順に解く。1問だけの小分類には出さない', async ({ page }) => {
  await page.goto('./#/questions/GK01-0013');
  await expect(heading(page)).toHaveText('GK01-0013');
  await expect(page.getByRole('heading', { name: 'あなたの回答' })).toBeVisible();
  await expect(section(page)).toHaveCount(0);

  await page.goto('./#/questions/GK01-0019');
  await expect(section(page)).toContainText('この問題の小分類「架空の小分類A-1」には 2問あります（この問題を含む）。');
  await section(page).getByRole('button', { name: '同じ小分類の2問を解く' }).click();

  // 番号の順（0001 → 0019）。×でホームの「続きから」に小分類の名前
  await expect(heading(page)).toHaveText('1 / 2');
  await expect(page.getByText(/「みかん法1」/)).toBeVisible();
  await page.getByRole('button', { name: 'とばす' }).click();
  await expect(heading(page)).toHaveText('2 / 2');
  await expect(page.getByText(/「みかん法19」/)).toBeVisible();
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole('link', { name: /続きから/ })).toContainText('基礎・歴史・架空の小分類A-1');

  // 途中の演習があれば確かめてから始める
  await page.goto('./#/questions/GK01-0001');
  await section(page).getByRole('button', { name: '同じ小分類の2問を解く' }).click();
  const dialog = page.getByRole('dialog', { name: '新しく始めますか？' });
  await expect(dialog).toContainText('途中の演習（2 / 2問目）は終わりにします。');
  await dialog.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 2');
});
