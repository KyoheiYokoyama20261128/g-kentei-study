import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, setUp } from './support';

/**
 * 演習の通しのテスト（design.md 7.1）。架空の教材だけを使う。
 * 架空の問題の選択肢は、正解が「…一度だけ出す手法である。」、不正解が「…何度も出し直す手法である。」（src/testing/fictionalTextbook.ts）
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
});

const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const correctChoice = (page: Page) => choices(page).filter({ hasText: '一度だけ出す' });
const wrongChoice = (page: Page) => choices(page).filter({ hasText: '何度も出し直す' }).first();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });

test('始める → 正解 → 解説 → 次へ → 不正解 → ×で閉じる → 続きから → 再読み込みしても同じ問題', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'すぐに解く' })).toBeVisible();
  await expect(page.getByText('全科目・未回答から10問')).toBeVisible();
  await page.getByRole('button', { name: '始める' }).click();

  await expect(page).toHaveURL(/#\/quiz$/);
  await expect(heading(page)).toHaveText('1 / 10');
  await expect(page.getByText('GK01・架空の大分類A・基礎')).toBeVisible();
  await expect(page.getByRole('button', { name: 'とばす' })).toBeVisible();

  // 正解をタップ → ○ 正解・解説（正解の肢 → 総合解説 → 残りの肢）・押せなくなる・［次へ］
  await correctChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/正解/);
  await expect(page.getByRole('status')).not.toHaveText(/不正解/);
  const titles = page.getByRole('region', { name: '解説' }).getByRole('heading');
  await expect(titles).toHaveCount(5);
  await expect(titles.nth(0)).toHaveText(/（正解）の解説/);
  await expect(titles.nth(1)).toHaveText('総合解説');
  for (const choice of await choices(page).all()) await expect(choice).toBeDisabled();
  await expect(page.getByText(/^対象：/)).toBeVisible();

  await page.getByRole('button', { name: '次へ' }).click();
  await expect(heading(page)).toHaveText('2 / 10');
  await expect(page.getByRole('status')).toHaveCount(0);

  // 不正解をタップ → ✗ 不正解・正解は〇・正解の肢に印
  await wrongChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/不正解。正解は[アイウエ]/);
  await expect(correctChoice(page)).toContainText('正解');
  await expect(titles.nth(0)).toHaveText(/（あなたの回答）の解説/);
  await expect(titles.nth(1)).toHaveText(/（正解）の解説/);
  await expect(titles.nth(2)).toHaveText('総合解説');
  const stem = await page.locator('.quiz__stem').textContent();

  // ×で閉じる → ホームの一番上に「続きから」
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(page).toHaveURL(/#\/$/);
  const resume = page.getByRole('link', { name: /続きから/ });
  await expect(resume).toContainText('全科目・未回答');
  await expect(resume).toContainText('2 / 10問目');

  // 続きから → 同じ問題が答えた後の状態で出る
  await resume.click();
  await expect(heading(page)).toHaveText('2 / 10');
  await expect(page.locator('.quiz__stem')).toHaveText(stem!);
  await expect(page.getByRole('status')).toHaveText(/不正解/);

  // 再読み込みしても同じ（いまの問題は IndexedDB のセッションにあり、URL には入れない）
  await page.reload();
  await expect(heading(page)).toHaveText('2 / 10');
  await expect(page.locator('.quiz__stem')).toHaveText(stem!);
  await expect(page.getByRole('status')).toHaveText(/不正解/);
});

test('最後まで進むと結果が出て、間違えた問題をもう一度解ける。結果から問題の詳細と回答の履歴を開ける', async ({ page }) => {
  await page.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 10');
  await correctChoice(page).click();
  await page.getByRole('button', { name: '次へ' }).click();
  await expect(heading(page)).toHaveText('2 / 10');
  await wrongChoice(page).click();
  await page.getByRole('button', { name: '次へ' }).click();
  for (let i = 3; i <= 10; i++) {
    await expect(heading(page)).toHaveText(`${i} / 10`);
    await page.getByRole('button', { name: 'とばす' }).click();
  }

  await expect(page).toHaveURL(/#\/quiz\/result\//);
  await expect(page.getByText('10問中 1問 正解（10%）')).toBeVisible();
  await expect(page.getByText('とばした 8問')).toBeVisible();
  const rows = page.getByRole('list', { name: '問題ごとの結果' }).getByRole('listitem');
  await expect(rows).toHaveCount(10);
  await expect(rows.nth(0)).toContainText('GK01-0001');
  await expect(rows.nth(0)).toContainText('正解');
  await expect(rows.nth(1)).toContainText('不正解');
  await expect(rows.nth(2)).toContainText('とばした');
  await expect(page.getByRole('button', { name: 'とばした8問を解く' })).toBeVisible();

  // 問題の詳細: 正解・解説・回答の履歴
  await rows.nth(1).getByRole('link').click();
  await expect(heading(page)).toHaveText('GK01-0002');
  await expect(page.getByRole('heading', { name: /（正解）の解説/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'あなたの回答' })).toBeVisible();
  await expect(page.getByText(/12\/10 20:00/)).toBeVisible();
  await expect(page.getByText(/を選択・/)).toBeVisible();
  await page.getByRole('button', { name: '戻る' }).click();

  await page.getByRole('button', { name: '間違えた1問をもう一度' }).click();
  await expect(heading(page)).toHaveText('1 / 1');
  await correctChoice(page).click();
  await page.getByRole('button', { name: '結果を見る' }).click();
  await expect(page.getByText('1問中 1問 正解（100%）')).toBeVisible();

  // ホームでは途中の演習が無いので「すぐに解く」（続きの未回答から）
  await page.getByRole('link', { name: 'ホームへ' }).click();
  await expect(page.getByRole('heading', { name: 'すぐに解く' })).toBeVisible();
});
