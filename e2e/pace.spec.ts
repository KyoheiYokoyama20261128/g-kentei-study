import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, NOW } from './support';

/**
 * 解くペース（PR 21。design.md 7.1）の通しのテスト。架空の教材だけを使う。
 * 所要時間は performance.now で測るので、時計を止めずに進める（page.clock.install と fastForward）。
 * 正解の肢は「…一度だけ出す手法である。」（src/testing/fictionalTextbook.ts）
 */

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW });
  await page.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  );
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
});

const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const correctChoice = (page: Page) => choices(page).filter({ hasText: '一度だけ出す' });
const wrongChoice = (page: Page) => choices(page).filter({ hasText: '何度も出し直す' }).first();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const pace = (page: Page) => page.getByRole('region', { name: '解くペース' });

/**
 * position 問目（見出し「n / total」）が出て、時間を測り始めてから seconds 秒たって答える
 * （画面の描画の後に測り始めるので、次の描画の機会まで待ってから時計を進める）
 */
async function answerAfter(page: Page, position: string, seconds: number, correct: boolean): Promise<void> {
  await expect(heading(page)).toHaveText(position);
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))));
  await page.clock.fastForward(seconds * 1000);
  await (correct ? correctChoice(page) : wrongChoice(page)).click();
  await expect(page.getByRole('status')).toHaveText(correct ? /正解/ : /不正解/);
}

test('平均の時間を本番のペースと比べ、正解したのに時間がかかった問題を解き直せる', async ({ page }) => {
  // 答える前は案内だけ
  await page.getByRole('link', { name: /^学習診断/ }).click();
  await expect(pace(page)).toContainText('まだ回答がありません。');
  await page.getByRole('button', { name: 'ホーム' }).click();

  // 1問目は90秒で正解（時間がかかった）、2問目は90秒で不正解（間違いノートへ。こちらには入らない）、3問目は30秒で正解
  await page.getByRole('button', { name: '始める' }).click();
  await answerAfter(page, '1 / 10', 90, true);
  await page.getByRole('button', { name: '次へ' }).click();
  await answerAfter(page, '2 / 10', 90, false);
  await page.getByRole('button', { name: '次へ' }).click();
  await answerAfter(page, '3 / 10', 30, true);
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();

  // 平均 70秒（210秒 ÷ 3問）。本番（約41秒）より 29秒遅い。時間がかかった問題は1問
  await page.getByRole('link', { name: /^学習診断/ }).click();
  await expect(pace(page)).toContainText('1問あたり 平均 1分10秒');
  await expect(pace(page)).toContainText('本番のペース（約41秒）より 29秒遅いです。');
  await expect(pace(page)).toContainText('時間がかかった問題 1問');
  await expect(page.getByRole('region', { name: '科目ごと' })).toContainText('・平均 1分10秒');

  // ［1問を解く］→ 途中の演習を終わりにして、1問目だけの演習。速く正解すると外れる
  await pace(page).getByRole('button', { name: '1問を解く' }).click();
  const dialog = page.getByRole('dialog', { name: '新しく始めますか？' });
  await dialog.getByRole('button', { name: '始める' }).click();
  await expect(page.getByText(/みかん法1」/)).toBeVisible();
  await answerAfter(page, '1 / 1', 20, true);
  await page.getByRole('button', { name: '結果を見る' }).click();
  await page.getByRole('link', { name: 'ホームへ' }).click();

  // 出題条件の対象「時間がかかった問題」も 0問になる
  await page.getByRole('link', { name: /^学習診断/ }).click();
  await expect(pace(page)).toContainText('時間がかかった問題 0問');
  await expect(pace(page).getByRole('button')).toHaveCount(0);
  await page.goto('./#/quiz/new');
  await page.getByRole('radio', { name: '時間がかかった問題' }).check();
  await expect(page.getByText('該当 0問')).toBeVisible();
});
