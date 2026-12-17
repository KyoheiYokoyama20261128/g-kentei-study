import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, setUp } from './support';

/**
 * 問題の検索（S14。PR 24。design.md 7.1）の通しのテスト。架空の教材（1冊150問）だけを使う。
 * 架空の問題の問題文は「架空のアルゴリズム「みかん法12」について…」、7の倍数は英語の語（gradient descent）が入る（src/testing/fictionalTextbook.ts）
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
});

const input = (page: Page) => page.getByRole('searchbox', { name: '探す語' });
const results = (page: Page) => page.getByRole('list', { name: '検索の結果' }).getByRole('listitem');
const resultsTitle = (page: Page) => page.getByRole('heading', { level: 2, name: /^検索の結果/ });

test('ホームから探し、当たった箇所を見て問題の詳細を開き、戻ると同じ結果。当たった問題をまとめて解ける', async ({ page }) => {
  // ホームのヘッダーの虫めがね → 検索の画面（すぐに打てる）
  await page.getByRole('link', { name: '問題を探す' }).click();
  await expect(page).toHaveURL(/#\/search$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('問題を探す');
  await expect(input(page)).toBeFocused();
  await expect(page.getByText(/^2文字以上で探します。/)).toBeVisible();

  // 1文字では探さない → 2文字以上で数と一覧
  await input(page).fill('み');
  await expect(resultsTitle(page)).toHaveCount(0);
  await input(page).fill('みかん法12');
  await expect(resultsTitle(page)).toHaveText('検索の結果 11問');
  await expect(results(page)).toHaveCount(11);
  const first = results(page).first();
  await expect(first).toContainText('GK01-0012');
  await expect(first).toContainText('問題文');
  await expect(first.locator('mark')).toHaveText('みかん法12');
  await expect(page).toHaveURL(/#\/search\?q=/);

  // 問題の詳細 → 戻ると同じ語と結果
  await first.getByRole('link').click();
  await expect(page).toHaveURL(/#\/questions\/GK01-0012$/);
  await page.goBack();
  await expect(input(page)).toHaveValue('みかん法12');
  await expect(resultsTitle(page)).toHaveText('検索の結果 11問');

  // 全角・大文字でも当たる。問題 ID でも探せる。当たらなければ案内
  await input(page).fill('ＧＲＡＤＩＥＮＴ');
  await expect(resultsTitle(page)).toHaveText('検索の結果 21問');
  await input(page).fill('gk01-0150');
  await expect(results(page)).toHaveCount(1);
  await expect(results(page).first()).toContainText('問題 ID');
  await input(page).fill('ぶどう法');
  await expect(page.getByText('当たる問題がありません。語を変えてみてください。')).toBeVisible();
  await expect(page.getByRole('button', { name: /問を解く$/ })).toHaveCount(0);

  // 多いときは先頭の30問を解く → 演習（×でホームへ）→「続きから」は「検索した問題」
  await input(page).fill('みかん法1');
  await expect(resultsTitle(page)).toHaveText('検索の結果 62問');
  await page.getByRole('button', { name: '先頭の30問を解く' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('1 / 30');
  await expect(page.getByText(/^GK01・/)).toBeVisible();
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(page.getByRole('link', { name: /続きから/ })).toContainText('検索した問題');
  await expect(page.getByRole('link', { name: /続きから/ })).toContainText('1 / 30問目');
});
