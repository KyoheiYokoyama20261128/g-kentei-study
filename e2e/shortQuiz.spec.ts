import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, NOW, setUp } from './support';

/**
 * 「5分だけ解く」（PR 31。design.md 7.1）の通しのテスト。架空の教材だけを使う。
 * 時計は止めておき、advance で進める（使った時間は操作の時刻の差で数える）
 */

const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const card = (page: Page, name: string) => page.getByRole('region', { name });

async function answer(page: Page, correct: boolean): Promise<void> {
  await choices(page).filter({ hasText: correct ? '一度だけ出す' : '何度も出し直す' }).first().click();
  await expect(page.getByRole('status')).toHaveText(correct ? /正解/ : /不正解/);
}

test('5分たったところで終わり、出した問題だけの結果になる。途中で閉じていた時間はほとんど数えない', async ({ page }) => {
  let now = NOW.getTime();
  const advance = async (seconds: number) => {
    now += seconds * 1000;
    await page.clock.setFixedTime(new Date(now));
  };
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01'), fakePdf('second.pdf', 'fake:GK02')]);
  await card(page, 'すぐに解く').getByRole('button', { name: '5分だけ解く' }).click();

  await expect(heading(page)).toHaveText('1問目・あと約5分');
  await advance(70);
  await answer(page, false);
  await expect(heading(page)).toHaveText('1問目・あと約4分');
  await page.getByRole('button', { name: '次へ' }).click();
  await expect(heading(page)).toHaveText('2問目・あと約4分');

  // 閉じて3時間後に続きから（数えるのは2分まで）
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await advance(3 * 60 * 60);
  const resume = page.getByRole('link', { name: /続きから/ });
  await expect(resume).toContainText('5分だけ解く');
  await expect(resume).toContainText('2問目・あと約4分');
  await resume.click();
  await answer(page, true);
  await expect(heading(page)).toHaveText('2問目・あと約2分');
  await page.getByRole('button', { name: '次へ' }).click();

  // 3問目を考えている間に5分たつ → 答えてから終わる（結果は出した3問だけ）
  await advance(115);
  await answer(page, true);
  await expect(heading(page)).toHaveText('3問目・時間になりました');
  await page.getByRole('button', { name: '結果を見る' }).click();
  await expect(page.getByText('3問中 2問 正解（67%）')).toBeVisible();
  await expect(page.getByText('5分たちました。おつかれさまでした')).toBeVisible();
  await expect(page.getByRole('list', { name: '問題ごとの結果' }).getByRole('listitem')).toHaveCount(3);

  // やり直しは時間で区切らない
  await page.getByRole('button', { name: '間違えた1問をもう一度' }).click();
  await expect(heading(page)).toHaveText('1 / 1');
});

test('今日のメニューがある日はそのカードに置き、復習の問題から出す', async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await page.getByRole('button', { name: '始める' }).click();
  await page.getByRole('button', { name: 'とばす' }).click();
  await answer(page, false); // GK01-0002
  await page.goto('./#/settings');
  await page.getByRole('textbox', { name: '試験日' }).fill('2027-01-31');
  await page.clock.setFixedTime(new Date('2026-12-11T20:00:00+09:00'));
  await page.goto('./#/');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  const menu = card(page, '今日のメニュー');
  await expect(menu).toContainText('復習 1問');
  await expect(page.getByRole('button', { name: '5分だけ解く' })).toHaveCount(1);
  await menu.getByRole('button', { name: '5分だけ解く' }).click();
  await page.getByRole('dialog', { name: '新しく始めますか？' }).getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1問目・あと約5分');
  await expect(page.getByText(/みかん法2」/)).toBeVisible();
  await answer(page, true);
  await page.getByRole('button', { name: '次へ' }).click();
  await expect(page.getByText(/みかん法1」/)).toBeVisible();
});
