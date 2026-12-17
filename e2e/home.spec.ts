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

test('知らない画面のアドレスは「ページが見つかりません」と出し、ホームへ戻れる', async ({ page }) => {
  await page.goto('./#/no-such-page');
  await expect(page.getByText('ページが見つかりません。')).toBeVisible();
  await page.getByRole('link', { name: 'ホームへ' }).click();
  await expect(page.getByRole('heading', { name: '教材がまだありません' })).toBeVisible();
  await expect(page).toHaveURL(/#\/$/);
});

test('設定の文字の大きさ（html の data-font-size）で本文の大きさが変わる', async ({ page }) => {
  await page.goto('./#/settings');
  await expect(page.getByRole('heading', { level: 1, name: '設定' })).toBeVisible();
  const bodySize = () => page.evaluate(() => getComputedStyle(document.body).fontSize);
  await expect.poll(bodySize).toBe('17px');
  await page.getByRole('radio', { name: '大', exact: true }).check();
  await expect.poll(bodySize).toBe('19px');
  await page.getByRole('radio', { name: '特大' }).check();
  await expect.poll(bodySize).toBe('21px');
});
