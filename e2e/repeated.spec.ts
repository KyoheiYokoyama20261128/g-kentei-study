import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, NOW, setUp } from './support';

/**
 * 同じ誤りの繰り返し（PR 22。design.md 7.1）の通しのテスト。架空の教材だけを使う。
 * 架空の問題の選択肢は、教材の順にア「…左から順に…」・イ「…右から順に…」・ウ「…まとめて…」・エ「…ばらばらに…」で、
 * 0001 の正解はア・0002 の正解はエ（src/testing/fictionalTextbook.ts）。選択肢はシャッフルされるので、文で選ぶ
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
});

const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const choiceI = (page: Page) => choices(page).filter({ hasText: '右から順に' });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const reviewLink = (page: Page, name: string) => page.getByRole('region', { name: '今日の復習' }).getByRole('link', { name: new RegExp(`^${name}`) });
const notebookRows = (page: Page) => page.getByRole('list', { name: '間違いノートの問題' }).getByRole('listitem');

async function advanceClock(page: Page, minutes: number): Promise<void> {
  await page.clock.setFixedTime(new Date(NOW.getTime() + minutes * 60_000));
}

test('同じ誤りの肢を2回選ぶと演習で知らせ、間違いノート・問題の詳細・学習診断にも出る', async ({ page }) => {
  // 1回目: イを選んで間違える（まだ知らせない）。2問目もイで1回だけ間違える
  await page.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 10');
  await choiceI(page).click();
  await expect(page.getByRole('status')).toHaveText(/不正解/);
  await expect(page.getByText(/前にもこの肢/)).toHaveCount(0);
  await page.getByRole('button', { name: '次へ' }).click();
  await advanceClock(page, 1);
  await choiceI(page).click();
  await expect(page.getByRole('status')).toHaveText(/不正解/);
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();

  // 間違いノートから解き直し、1問目でまたイを選ぶ → 結果の下に知らせ（記号は表示の記号）
  await reviewLink(page, '間違いノート').click();
  await expect(notebookRows(page)).toHaveCount(2);
  await expect(page.getByText('同じ誤り', { exact: true })).toHaveCount(0);
  await advanceClock(page, 2);
  await page.getByRole('button', { name: '2問を解く' }).click();
  await page.getByRole('dialog', { name: '新しく始めますか？' }).getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 2');
  await choiceI(page).click();
  await expect(page.getByRole('status')).toHaveText(/不正解/);
  await expect(page.getByText(/^前にもこの肢（[アイウエ]）を選んで間違えています（2回目）。/)).toBeVisible();
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();

  // 間違いノートの行の印は1問目だけ。問題の詳細は教材の記号で
  await reviewLink(page, '間違いノート').click();
  const rows = notebookRows(page);
  await expect(rows.filter({ hasText: 'GK01-0001' })).toContainText('同じ誤り');
  await expect(rows.filter({ hasText: 'GK01-0002' })).not.toContainText('同じ誤り');
  await rows.filter({ hasText: 'GK01-0001' }).getByRole('link').click();
  await expect(page.getByText('同じ誤り: イを2回選んで間違えています')).toBeVisible();
  await page.goto('./');

  // 学習診断: 1問と［1問を解く］→ その問題だけの演習
  await page.getByRole('link', { name: /^学習診断/ }).click();
  const repeated = page.getByRole('region', { name: '同じ誤りの繰り返し' });
  await expect(repeated).toContainText('同じ誤りを繰り返した問題 1問');
  await repeated.getByRole('button', { name: '1問を解く' }).click();
  await page.getByRole('dialog', { name: '新しく始めますか？' }).getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 1');
  await expect(page.getByText(/みかん法1」/)).toBeVisible();

  // 出題条件の対象でも 1問
  await page.goto('./#/quiz/new');
  await page.getByRole('radio', { name: '同じ誤りを繰り返した問題' }).check();
  await expect(page.getByText(/^該当 1問/)).toBeVisible();
});
