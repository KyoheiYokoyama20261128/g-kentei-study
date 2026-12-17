import { expect, test } from '@playwright/test';
import { setUp } from './support';

test.beforeEach(async ({ page }) => {
  await setUp(page);
});

test('ホームが開き、教材が無いときの案内が出る', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveTitle('G検定 学習');
  await expect(page.getByRole('heading', { level: 1, name: 'G検定 学習' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '教材がまだありません' })).toBeVisible();
  await expect(page.getByText('解析はこの端末の中だけで行います')).toBeVisible();
});

test('知らない画面のアドレスはホームに戻る', async ({ page }) => {
  await page.goto('./#/no-such-page');
  await expect(page.getByRole('heading', { level: 1, name: 'G検定 学習' })).toBeVisible();
  await expect(page).toHaveURL(/#\/$/);
});
