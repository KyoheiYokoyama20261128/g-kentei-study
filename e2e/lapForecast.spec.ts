import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, setUp } from './support';

/**
 * 1周の見通し（PR 26。design.md 7.1）の通しのテスト。架空の教材（1冊150問）だけを使う。
 * 時刻は 2026-12-10(木) 20:00（日本時間）。ペースは直近7日（今日を除く）に初めて答えた問題の数 ÷ 7
 */

/** ホームの試験までのカードに添える1行 */
const lapLine = (page: Page) => page.locator('.study-goal__lap');
const lapSection = (page: Page) => page.getByRole('region', { name: '1周の見通し' });
const examDateInput = (page: Page) => page.getByRole('textbox', { name: '試験日' });
const correctChoice = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button').filter({ hasText: '一度だけ出す' });

async function setExamDate(page: Page, date: string): Promise<void> {
  await page.goto('./#/settings');
  await examDateInput(page).fill(date);
  await expect(examDateInput(page)).toHaveValue(date);
  await page.goto('./#/');
}

/** ホームの［始める］（全科目・未回答から10問）で、n問に正解してホームに戻る */
async function answer(page: Page, count: number): Promise<void> {
  await page.getByRole('button', { name: '始める' }).click();
  for (let i = 0; i < count; i++) {
    if (i > 0) await page.getByRole('button', { name: '次へ' }).click();
    await correctChoice(page).click();
    await expect(page.getByRole('status')).toHaveText(/正解/);
  }
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
}

test.beforeEach(async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
});

test('直近7日のペースから1周する日を見込み、試験日に間に合わなければ足りない1日あたりの問題数を出す', async ({ page }) => {
  // 試験日が無いとき: ホームには出さず、学習診断で試験日の設定を案内する
  await page.goto('./#/');
  await expect(lapLine(page)).toHaveCount(0);
  await page.getByRole('link', { name: /^学習診断/ }).click();
  await expect(lapSection(page)).toContainText('1周まで あと 150問');
  await expect(lapSection(page)).toContainText('取り込んだ 150問のうち 0問に答えました。');
  await expect(lapSection(page)).toContainText('直近7日（今日を除く）に新しく答えた問題がないため、終わる日の見込みは出せません。');
  await expect(lapSection(page)).toContainText('試験日を設定すると、試験日に間に合うかも出します。');

  // 試験日 12/20（残り 10日）。まだペースが無いので、必要な問題数だけ（150 ÷ 10 = 15問）
  await setExamDate(page, '2026-12-20');
  await expect(lapLine(page)).toHaveText('直近7日は新しい問題を解いていません。試験までに1周するには1日 15問が必要です');

  // 今日 7問に答えても、今日の分はペースに入れない
  await answer(page, 7);
  await expect(lapLine(page)).toHaveText('直近7日は新しい問題を解いていません。試験までに1周するには1日 15問が必要です');

  // 翌朝: ペースは 7問 ÷ 7日 = 1日 1問。残り 143問は 5/2ごろ。試験日の前日までの 9日で 1日 16問（あと 15問）
  await page.clock.setFixedTime(new Date('2026-12-11T07:00:00+09:00'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(lapLine(page)).toHaveText('このままだと 5/2ごろに1周。1日あと 15問で間に合います');
  await page.getByRole('link', { name: /^学習診断/ }).click();
  await expect(lapSection(page)).toContainText('1周まで あと 143問');
  await expect(lapSection(page)).toContainText('取り込んだ 150問のうち 7問に答えました。');
  await expect(lapSection(page)).toContainText('直近7日（今日を除く）のペースは1日 平均 1問で、このペースなら 5/2ごろに1周します。');
  await expect(lapSection(page)).toContainText('試験日（12/20）の前日までに1周するには、1日 16問（いまより 15問多く）が必要です。');

  // 試験日を先にすると間に合う
  await setExamDate(page, '2027-06-01');
  await expect(lapLine(page)).toHaveText('このペースなら 5/2ごろに1周（間に合います）');
  await page.getByRole('link', { name: /^学習診断/ }).click();
  await expect(lapSection(page)).toContainText('試験日（6/1）の前日までに1周できる見込みです。');
});
