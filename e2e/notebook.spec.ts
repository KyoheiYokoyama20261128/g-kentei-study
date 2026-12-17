import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, NOW, setUp } from './support';

/**
 * 間違いノートとブックマークの通しのテスト（design.md 7.1・7章の10）。架空の教材だけを使う。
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
const reviewLink = (page: Page, name: string) => page.getByRole('region', { name: '今日の復習' }).getByRole('link', { name: new RegExp(`^${name}`) });
const notebookRows = (page: Page, name: string) => page.getByRole('list', { name: `${name}の問題` }).getByRole('listitem');

/**
 * 時刻は固定なので、回答の前後が分かるよう1回答えるごとに1分進める
 * （同じ時刻の回答は ID の順に並ぶ。実際には同じミリ秒に2回答えることはない）
 */
async function advanceClock(page: Page, minutes: number): Promise<void> {
  await page.clock.setFixedTime(new Date(NOW.getTime() + minutes * 60_000));
}

test('間違えた問題が間違いノートに入り、2回続けて正解すると外れる', async ({ page }) => {
  await expect(reviewLink(page, '間違いノート')).toContainText('0問');
  await page.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 10');
  await wrongChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/不正解/);
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();

  // ホームの「今日の復習」→ 間違いノート（連続正解 0 / 2）
  await expect(reviewLink(page, '間違いノート')).toContainText('1問');
  await reviewLink(page, '間違いノート').click();
  await expect(page).toHaveURL(/#\/notebook\?tab=mistakes$/);
  await expect(page.getByRole('radio', { name: /間違いノート/ })).toBeChecked();
  const rows = notebookRows(page, '間違いノート');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('GK01-0001');
  await expect(rows.first()).toContainText('連続正解 0 / 2');

  // ［1問を解く］→ 途中の演習があるので確認 → 正解（1回目）
  await advanceClock(page, 1);
  await page.getByRole('button', { name: '1問を解く' }).click();
  const dialog = page.getByRole('dialog', { name: '新しく始めますか？' });
  await expect(dialog).toContainText('途中の演習（1 / 10問目）は終わりにします。');
  await dialog.getByRole('button', { name: '始める' }).click();
  await expect(page).toHaveURL(/#\/quiz$/);
  await expect(heading(page)).toHaveText('1 / 1');
  await expect(page.getByText(/^GK01・/)).toBeVisible();
  await correctChoice(page).click();
  await page.getByRole('button', { name: '結果を見る' }).click();
  await expect(page.getByText('1問中 1問 正解（100%）')).toBeVisible();
  await page.getByRole('link', { name: 'ホームへ' }).click();

  // 1回の正解ではまだ残る（連続正解 1 / 2）
  await expect(reviewLink(page, '間違いノート')).toContainText('1問');
  await reviewLink(page, '間違いノート').click();
  await expect(notebookRows(page, '間違いノート').first()).toContainText('連続正解 1 / 2');

  // 2回目の正解で外れる（途中の演習は無いので確認は出ない）
  await advanceClock(page, 2);
  await page.getByRole('button', { name: '1問を解く' }).click();
  await expect(heading(page)).toHaveText('1 / 1');
  await correctChoice(page).click();
  await page.getByRole('button', { name: '結果を見る' }).click();
  await page.getByRole('link', { name: 'ホームへ' }).click();
  await expect(reviewLink(page, '間違いノート')).toContainText('0問');
  await reviewLink(page, '間違いノート').click();
  await expect(page.getByRole('heading', { name: '間違いノートは空です' })).toBeVisible();
  await expect(page.getByRole('button', { name: /問を解く$/ })).toHaveCount(0);

  // 出題条件の「間違いノート」でも外れた問題は数えない
  await page.goto('./#/quiz/new');
  await page.getByRole('radio', { name: '間違いノート' }).check();
  await expect(page.getByText('該当 0問')).toBeVisible();
});

test('☆ でブックマークし、一覧・出題条件で使える。問題の詳細で外せる', async ({ page }) => {
  await page.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 10');
  const star = page.getByRole('button', { name: 'ブックマーク' });
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  await star.click();
  await expect(star).toHaveAttribute('aria-pressed', 'true');

  // 次の問題では付いていない。前の問題の印は残る（再読み込みしても）
  await correctChoice(page).click();
  await page.getByRole('button', { name: '次へ' }).click();
  await expect(heading(page)).toHaveText('2 / 10');
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await page.reload();

  // ホーム → ブックマークのタブ（最後の回答の ○✗ を添える）
  await expect(reviewLink(page, 'ブックマーク')).toContainText('1問');
  await reviewLink(page, 'ブックマーク').click();
  await expect(page).toHaveURL(/#\/notebook\?tab=bookmarks$/);
  await expect(page.getByRole('radio', { name: /ブックマーク/ })).toBeChecked();
  const rows = notebookRows(page, 'ブックマーク');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('GK01-0001');
  await expect(rows.first()).toContainText('○ 正解');

  // タブを切り替えると URL も変わる（間違いノートは空）
  await page.getByRole('radio', { name: /間違いノート/ }).check();
  await expect(page).toHaveURL(/#\/notebook\?tab=mistakes$/);
  await expect(page.getByRole('heading', { name: '間違いノートは空です' })).toBeVisible();
  await page.getByRole('radio', { name: /ブックマーク/ }).check();

  // 出題条件の「対象」でもブックマークだけを選べる
  await page.goto('./#/quiz/new');
  await page.getByRole('radio', { name: 'ブックマーク' }).check();
  await expect(page.getByText('該当 1問（すべて出します）')).toBeVisible();
  await expect(page.getByRole('button', { name: '1問で始める' })).toBeEnabled();

  // 一覧から問題の詳細を開き、☆ を外す → 戻ると一覧は空
  await page.goto('./#/notebook?tab=bookmarks');
  await notebookRows(page, 'ブックマーク').first().getByRole('link').click();
  await expect(heading(page)).toHaveText('GK01-0001');
  const detailStar = page.getByRole('button', { name: 'ブックマーク' });
  await expect(detailStar).toHaveAttribute('aria-pressed', 'true');
  await detailStar.click();
  await expect(detailStar).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: '戻る' }).click();
  await expect(page).toHaveURL(/#\/notebook\?tab=bookmarks$/);
  await expect(page.getByRole('heading', { name: 'ブックマークはありません' })).toBeVisible();
});

test('科目で絞ると URL に入り、問題の詳細から戻っても同じ。絞った問題だけを解く', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('second.pdf', 'fake:GK02')]);
  for (const id of ['GK01-0001', 'GK02-0001', 'GK02-0002']) {
    await page.goto(`./#/questions/${id}`);
    await expect(heading(page)).toHaveText(id);
    await page.getByRole('button', { name: 'ブックマーク' }).click();
    await expect(page.getByRole('button', { name: 'ブックマーク' })).toHaveAttribute('aria-pressed', 'true');
  }

  await page.goto('./#/notebook?tab=bookmarks');
  await expect(notebookRows(page, 'ブックマーク')).toHaveCount(3);
  await expect(page.getByRole('radio', { name: /^全科目/ })).toBeChecked();
  await page.getByRole('radio', { name: '機械学習 2問（GK02）' }).check();
  await expect(page).toHaveURL(/#\/notebook\?tab=bookmarks&subject=GK02$/);
  await expect(notebookRows(page, 'ブックマーク')).toHaveCount(2);

  await notebookRows(page, 'ブックマーク').first().getByRole('link').click();
  await expect(heading(page)).toHaveText('GK02-0001');
  await page.getByRole('button', { name: '戻る' }).click();
  await expect(page.getByRole('radio', { name: '機械学習 2問（GK02）' })).toBeChecked();
  await expect(notebookRows(page, 'ブックマーク')).toHaveCount(2);

  await page.getByRole('button', { name: '2問を解く' }).click();
  await expect(heading(page)).toHaveText('1 / 2');
  await expect(page.getByText(/^GK02・/)).toBeVisible();
});
