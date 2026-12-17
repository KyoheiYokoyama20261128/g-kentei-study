import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, setUp } from './support';

/**
 * 学習カレンダーの通しのテスト（design.md 7.1・7章の19）。架空の教材だけを使う。
 * 時刻は 2026-12-10(木) 20:00（日本時間。e2e/support.ts）
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
});

const calendarCard = (page: Page) => page.getByRole('link', { name: /^学習カレンダー/ });
const correctChoice = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button').filter({ hasText: '一度だけ出す' });

/** 日本時間のその日の 20:00 にして、アプリが前面に戻ったことにする */
async function goToDay(page: Page, date: string): Promise<void> {
  await page.clock.setFixedTime(new Date(`${date}T20:00:00+09:00`));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
}

/** ホームの［始める］（すぐに解く）で n問に正解してホームに戻る */
async function answer(page: Page, count: number): Promise<void> {
  await page.getByRole('button', { name: '始める' }).click();
  for (let i = 0; i < count; i++) {
    if (i > 0) await page.getByRole('button', { name: '次へ' }).click();
    await correctChoice(page).click();
    await expect(page.getByRole('status')).toHaveText(/正解/);
  }
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
}

test('答えた日が続いた日数と日ごとの回答数に出る。日をまたぐと「今日はまだ」、途切れると0から', async ({ page }) => {
  await expect(calendarCard(page)).toContainText('まだ記録がありません');
  await answer(page, 2);
  await expect(calendarCard(page)).toContainText('1日連続・今日 2問');

  await goToDay(page, '2026-12-11');
  await expect(calendarCard(page)).toContainText('1日連続・今日はまだです');
  // 昨日の演習の続きから1問
  await page.getByRole('link', { name: /続きから/ }).click();
  await page.getByRole('button', { name: '次へ' }).click();
  await correctChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/正解/);
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(calendarCard(page)).toContainText('2日連続・今日 1問');

  await calendarCard(page).click();
  await expect(page).toHaveURL(/#\/calendar$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('学習カレンダー');
  await expect(page.getByRole('heading', { name: '2日連続・今日 1問' })).toBeVisible();
  await expect(page.getByText('いちばん長く続いた日数: 2日')).toBeVisible();
  const table = page.getByRole('table', { name: /日ごとの回答数/ });
  await expect(table.getByRole('cell', { name: '12月10日（木） 2問' })).toBeAttached();
  await expect(table.getByRole('cell', { name: '12月11日（金） 1問' })).toBeAttached();
  await expect(table.getByRole('cell', { name: '12月9日（水） なし' })).toBeAttached();
  await expect(page.getByText('直近13週間: 学習した日 2日・回答 3問')).toBeVisible();

  // 1日あくと途切れる（最長は残る）
  await goToDay(page, '2026-12-13');
  await expect(page.getByRole('heading', { name: '今日はまだ解いていません' })).toBeVisible();
  await expect(page.getByText('いちばん長く続いた日数: 2日')).toBeVisible();
  await page.getByRole('button', { name: 'ホーム' }).click();
  await expect(calendarCard(page)).toContainText('今日はまだ解いていません');
});
