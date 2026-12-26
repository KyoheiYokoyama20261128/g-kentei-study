import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, setUp } from './support';

/**
 * 押し間違いの取り消し（PR 32。design.md 7.1）の通しのテスト。架空の教材だけを使う。
 * 正解の肢は「…一度だけ出す手法である。」（src/testing/fictionalTextbook.ts）
 */

const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const correctChoice = (page: Page) => choices(page).filter({ hasText: '一度だけ出す' });
const wrongChoice = (page: Page) => choices(page).filter({ hasText: '何度も出し直す' }).first();
const status = (page: Page) => page.getByRole('status');
const retract = (page: Page) => page.getByRole('button', { name: '押し間違えたので答え直す' });

test('間違えた直後だけ取り消して答え直せて、取り消した回答は記録に数えない', async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await page.getByRole('button', { name: '始める' }).click();
  await expect(retract(page)).toHaveCount(0);

  // 1問目: 押し間違い → 取り消す → 答える前に戻る（開き直しても）→ 正解
  await wrongChoice(page).click();
  await expect(status(page)).toHaveText(/不正解/);
  await retract(page).click();
  await expect(status(page)).toHaveCount(0);
  await expect(page.getByRole('list', { name: '選択肢' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'とばす' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'とばす' })).toBeVisible();
  await correctChoice(page).click();
  await expect(status(page)).toHaveText(/正解/);
  await expect(status(page)).toBeFocused();
  await expect(retract(page)).toHaveCount(0); // 正解なら出さない

  // 2問目: 取り消してから、また間違えたら、その回答は残る
  await page.getByRole('button', { name: '次へ' }).click();
  await wrongChoice(page).click();
  await retract(page).click();
  await wrongChoice(page).click();
  await expect(status(page)).toHaveText(/不正解/);
  await expect(page.getByText(/前にもこの肢/)).toHaveCount(0);
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();

  await expect(page.getByRole('region', { name: '今日の復習' }).getByRole('link', { name: /^間違いノート/ })).toContainText('1問');
  await page.goto('./#/questions/GK01-0001');
  await expect(page.locator('.history__row')).toHaveCount(1);
  await page.goto('./#/stats');
  await expect(page.getByRole('region', { name: '実力の目安' })).toContainText('1 / 2問 正解');
});
