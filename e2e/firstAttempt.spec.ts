import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, NOW, setUp } from './support';

/**
 * 実力の目安（PR 30。design.md 7.1）の通しのテスト。架空の教材だけを使う。
 * 時刻は 2026-12-10(木) 20:00（日本時間）から。「すぐに解く」は GK01 と GK02 を交互に出す（PR 29）
 */

const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const section = (page: Page) => page.getByRole('region', { name: '実力の目安' });
const rows = (page: Page, name: string) => section(page).getByRole('list', { name }).getByRole('listitem');

async function answer(page: Page, correct: boolean): Promise<void> {
  await choices(page).filter({ hasText: correct ? '一度だけ出す' : '何度も出し直す' }).first().click();
  await expect(page.getByRole('status')).toHaveText(correct ? /正解/ : /不正解/);
}

test('初めて解いたときの正答率を週と科目ごとに出し、解き直しても変わらない', async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01'), fakePdf('second.pdf', 'fake:GK02')]);
  await page.goto('./#/stats');
  await expect(section(page)).toContainText('まだ回答がありません。');
  await page.goto('./#/');

  // 今週: GK01 正解・GK02 不正解
  await page.getByRole('button', { name: '始める' }).click();
  await answer(page, true);
  await page.getByRole('button', { name: '次へ' }).click();
  await answer(page, false);
  await page.goto('./#/stats');
  await expect(section(page)).toContainText('初めて解いたときの正答率 50%');
  await expect(section(page)).toContainText('最新の回答での正答率は 50%です。');

  // 次の週: 間違えた GK02 の問題を解き直して正解（実力の目安は変わらない）
  await page.clock.setFixedTime(new Date(NOW.getTime() + 7 * 24 * 60 * 60_000));
  await page.goto('./#/notebook?tab=mistakes');
  await page.getByRole('button', { name: '1問を解く' }).click();
  await page.getByRole('dialog', { name: '新しく始めますか？' }).getByRole('button', { name: '始める' }).click();
  await answer(page, true);
  await page.goto('./#/stats');
  await expect(section(page)).toContainText('最新の回答での正答率は 100%です。');
  await expect(section(page)).toContainText('初めて解いたときの正答率 50%');
  await expect(rows(page, '週ごと')).toHaveText([/^12\/6〜12\/12.*50%.*1 \/ 2問/]);

  // 同じ週に新しい問題（GK01）に正解すると、週が増えて科目の数も変わる
  await page.goto('./#/');
  await page.getByRole('link', { name: /続きから/ }).click();
  await page.getByRole('button', { name: '結果を見る' }).click();
  await page.getByRole('link', { name: 'ホームへ' }).click();
  await page.getByRole('button', { name: '始める' }).click();
  await answer(page, true);
  await page.goto('./#/stats');
  await expect(rows(page, '週ごと')).toHaveText([/^12\/6〜12\/12.*1 \/ 2問/, /^12\/13〜12\/19.*100%.*1 \/ 1問/]);
  await expect(rows(page, '科目ごと')).toHaveText([/^GK01.*100%.*2 \/ 2問/, /^GK02.*0%.*0 \/ 1問/]);
});
