import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, NOW, setUp } from './support';

/**
 * 「自信なし」の印の通しのテスト（PR 20。design.md 7.1）。架空の教材だけを使う。
 * 架空の問題の選択肢は、正解が「…一度だけ出す手法である。」（src/testing/fictionalTextbook.ts）
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
});

const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const correctChoice = (page: Page) => choices(page).filter({ hasText: '一度だけ出す' });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const unsureButton = (page: Page) => page.getByRole('region', { name: '操作' }).getByRole('button', { name: '自信なし' });
const reviewLink = (page: Page, name: string) => page.getByRole('region', { name: '今日の復習' }).getByRole('link', { name: new RegExp(`^${name}`) });
const notebookRows = (page: Page, name: string) => page.getByRole('list', { name: `${name}の問題` }).getByRole('listitem');

async function advanceClock(page: Page, minutes: number): Promise<void> {
  await page.clock.setFixedTime(new Date(NOW.getTime() + minutes * 60_000));
}

test('答える前にも後にも「自信なし」を押せて、正解でも間違いノートに入る', async ({ page }) => {
  await page.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 10');

  // 1問目: 答える前に押す → 正解しても印が残る（開き直しても）
  await expect(unsureButton(page)).toHaveAttribute('aria-pressed', 'false');
  await unsureButton(page).click();
  await expect(unsureButton(page)).toHaveAttribute('aria-pressed', 'true');
  await correctChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/正解/);
  await expect(unsureButton(page)).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByRole('status')).toHaveText(/正解/);
  await expect(unsureButton(page)).toHaveAttribute('aria-pressed', 'true');

  // 2問目: 前の問題の印は引き継がない。答えた後に押す・外す・また押す
  await page.getByRole('button', { name: '次へ' }).click();
  await expect(heading(page)).toHaveText('2 / 10');
  await expect(unsureButton(page)).toHaveAttribute('aria-pressed', 'false');
  await advanceClock(page, 1);
  await correctChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/正解/);
  for (const pressed of ['true', 'false', 'true']) {
    await unsureButton(page).click();
    await expect(unsureButton(page)).toHaveAttribute('aria-pressed', pressed);
  }

  // 3問目: 押さずに正解 → 間違いノートには入らない
  await page.getByRole('button', { name: '次へ' }).click();
  await expect(heading(page)).toHaveText('3 / 10');
  await advanceClock(page, 2);
  await correctChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/正解/);
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();

  await expect(reviewLink(page, '間違いノート')).toContainText('2問');
  await reviewLink(page, '間違いノート').click();
  const rows = notebookRows(page, '間違いノート');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('GK01-0001');
  await expect(rows.nth(1)).toContainText('GK01-0002');
  await expect(rows.nth(0)).toContainText('連続正解 0 / 2');
  await expect(page.getByText('「自信なし」で答えた正解も、間違えたときと同じに扱います。')).toBeVisible();

  // 問題の詳細の履歴に「正解（自信なし）」
  await rows.nth(0).getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'あなたの回答' })).toBeVisible();
  await expect(page.locator('.history')).toContainText('正解（自信なし）');
});
