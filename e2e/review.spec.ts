import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, setUp } from './support';

/**
 * 間隔をあけた復習の通しのテスト（design.md 7.1・7章の15）。架空の教材だけを使う。
 * 架空の問題の選択肢は、正解が「…一度だけ出す手法である。」、不正解が「…何度も出し直す手法である。」（src/testing/fictionalTextbook.ts）。
 * 復習の間隔は 1・3・7・14・30日（src/config/reviewIntervals.ts）
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
});

const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const correctChoice = (page: Page) => choices(page).filter({ hasText: '一度だけ出す' });
const wrongChoice = (page: Page) => choices(page).filter({ hasText: '何度も出し直す' }).first();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const dueLink = (page: Page) => page.getByRole('region', { name: '今日の復習' }).getByRole('link', { name: /^復習の日が来た問題/ });
const dueRows = (page: Page) => page.getByRole('list', { name: '復習の日の問題' }).getByRole('listitem');

/** 日本時間のその日の 20:00 にして、アプリが前面に戻ったことにする（「今日」が切り替わる） */
async function goToDay(page: Page, date: string): Promise<void> {
  await page.clock.setFixedTime(new Date(`${date}T20:00:00+09:00`));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
}

test('間違えた問題は翌日に復習の日が来て、予定日以降に正解すると次は 3日後になる', async ({ page }) => {
  // 12/10 に 1問目を間違える。その日のうちは復習の日はまだ来ない
  await page.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 10');
  await wrongChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/不正解/);
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(dueLink(page)).toContainText('0問');

  // 翌日（12/11）に前面に戻ると 1問
  await goToDay(page, '2026-12-11');
  await expect(dueLink(page)).toContainText('1問');

  // 2日あいて 12/13 に開くと、予定日（12/11）から 2日遅れ
  await goToDay(page, '2026-12-13');
  await dueLink(page).click();
  await expect(page).toHaveURL(/#\/notebook\?tab=due$/);
  await expect(page.getByRole('radio', { name: /復習の日/ })).toBeChecked();
  await expect(page.getByText('予定日以降に正解するたびに 3・7・14・30日後へ延び、最後まで正解すると外れます。')).toBeVisible();
  await expect(dueRows(page)).toHaveCount(1);
  await expect(dueRows(page).first()).toContainText('GK01-0001');
  await expect(dueRows(page).first()).toContainText('予定日 2日前');

  // ［1問を解く］→ 途中の演習があるので確認 → 正解
  await page.getByRole('button', { name: '1問を解く' }).click();
  const dialog = page.getByRole('dialog', { name: '新しく始めますか？' });
  await dialog.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 1');
  await correctChoice(page).click();
  await page.getByRole('button', { name: '結果を見る' }).click();
  await expect(page.getByText('1問中 1問 正解（100%）')).toBeVisible();
  await page.getByRole('link', { name: 'ホームへ' }).click();

  // 次は正解した日（12/13）から 3日後の 12/16。間違いノートには残る（2回続けて正解するまで）
  await expect(dueLink(page)).toContainText('0問');
  await expect(page.getByRole('region', { name: '今日の復習' }).getByRole('link', { name: /^間違いノート/ })).toContainText('1問');
  await dueLink(page).click();
  await expect(page.getByRole('heading', { name: '今日復習する問題はありません' })).toBeVisible();
  await expect(page.getByRole('button', { name: /問を解く$/ })).toHaveCount(0);

  await goToDay(page, '2026-12-15');
  await expect(page.getByRole('heading', { name: '今日復習する問題はありません' })).toBeVisible();
  await goToDay(page, '2026-12-16');
  await expect(dueRows(page)).toHaveCount(1);
  await expect(dueRows(page).first()).toContainText('予定日 今日');
});

test('出題条件の対象で「復習の日が来た問題」を選べる', async ({ page }) => {
  // 12/10 に 2問を間違え、1問に正解する
  await page.getByRole('button', { name: '始める' }).click();
  for (const [i, choice] of [wrongChoice, wrongChoice, correctChoice].entries()) {
    await expect(heading(page)).toHaveText(`${i + 1} / 10`);
    await choice(page).click();
    await page.getByRole('button', { name: '次へ' }).click();
  }
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();

  await page.goto('./#/quiz/new');
  await page.getByRole('radio', { name: '復習の日が来た問題' }).check();
  await expect(page.getByText('該当 0問')).toBeVisible();

  // 翌日は間違えた 2問だけ
  await goToDay(page, '2026-12-11');
  await page.reload();
  await page.getByRole('radio', { name: '復習の日が来た問題' }).check();
  await expect(page.getByText('該当 2問（すべて出します）')).toBeVisible();
  await page.getByRole('button', { name: '2問で始める' }).click();
  await expect(page.getByRole('dialog', { name: '新しく始めますか？' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 2');
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();

  // ホームの「続きから」は対象の名前で
  await expect(page.getByRole('link', { name: /続きから/ })).toContainText('復習の日');
});

test('一度も間違えていない問題は、21日後に1回だけ確認に出る（PR 28）', async ({ page }) => {
  await page.getByRole('button', { name: '始める' }).click();
  await correctChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/正解/);
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await goToDay(page, '2026-12-30');
  await expect(dueLink(page)).toContainText('0問');

  await goToDay(page, '2026-12-31');
  await expect(dueLink(page)).toContainText('1問');
  await dueLink(page).click();
  await expect(page.getByText('一度も間違えていない問題も、初めて正解した日の21日後に1回だけ確認します。')).toBeVisible();
  await page.getByRole('button', { name: '1問を解く' }).click();
  await page.getByRole('dialog', { name: '新しく始めますか？' }).getByRole('button', { name: '始める' }).click();
  await correctChoice(page).click();
  await page.getByRole('button', { name: '結果を見る' }).click();
  await page.getByRole('link', { name: 'ホームへ' }).click();
  await expect(dueLink(page)).toContainText('0問');

  // 確認が済んだら、もう出ない
  await goToDay(page, '2027-03-31');
  await expect(dueLink(page)).toContainText('0問');
});
