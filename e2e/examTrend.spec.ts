import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, NOW } from './support';

/**
 * 模試の得点の推移（PR 23。design.md 7.1）の通しのテスト。架空の教材（GK01・GK02）だけを使う。
 * 模試は時計を止めずに進める（mockExam.spec.ts と同じ）。NOW は 2026-12-10(木) 20:00（日本時間）
 */

const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const correctChoice = (page: Page) => choices(page).filter({ hasText: '一度だけ出す' });
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const trend = (page: Page) => page.getByRole('region', { name: '得点の推移' });

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW });
  await page.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  );
  await importFictionalBooks(page, [fakePdf('GK01.pdf', 'fake:GK01'), fakePdf('GK02.pdf', 'fake:GK02')]);
});

/** 準備の画面から 29問・20分を始め、answer が true の問題だけ正解を選んで（ほかは未回答）終了して採点し、準備の画面に戻る */
async function takeExam(page: Page, answer: (meta: string) => boolean): Promise<void> {
  await page.getByRole('button', { name: '29問・20分で始める' }).click();
  await expect(title(page)).toHaveText('1 / 29');
  for (let i = 1; i <= 29; i++) {
    if (i > 1) {
      await page.getByRole('button', { name: '次 ›' }).click();
      await expect(title(page)).toHaveText(`${i} / 29`);
    }
    const meta = (await page.getByText(/^GK0[12]・/).textContent()) ?? '';
    if (answer(meta)) {
      await correctChoice(page).click();
      await expect(correctChoice(page)).toHaveAttribute('aria-pressed', 'true');
    }
  }
  await page.getByRole('button', { name: '終了して採点' }).click();
  await page.getByRole('dialog', { name: '終了して採点しますか？' }).getByRole('button', { name: '採点する' }).click();
  await expect(page).toHaveURL(/#\/exam\/result\//);
  await page.getByRole('button', { name: '模試' }).click();
  await expect(page).toHaveURL(/#\/exam$/);
}

test('模試を解くと準備の画面に得点の推移が出る。2回目から前回との差とグラフ、科目ごとは直近の回を合わせて低い順', async ({ page }) => {
  await page.goto('./#/exam');
  await expect(page.getByRole('heading', { name: 'これまでの結果' })).toHaveCount(0);
  await expect(trend(page)).toHaveCount(0);

  // 1回目: 何も選ばずに終える → 0%。グラフはまだ出ない。どの科目も 0% なので弱い科目は無い
  await takeExam(page, () => false);
  await expect(trend(page)).toContainText('最新 0%（0 / 29問）');
  await expect(trend(page)).toContainText('2回以上解くと、正答率の推移をグラフで出します。');
  await expect(trend(page).getByRole('img')).toHaveCount(0);
  await expect(trend(page).getByRole('heading', { name: '科目ごと（直近1回）' })).toBeVisible();
  await expect(trend(page)).not.toContainText('弱い科目');

  // 2回目: GK01 の問題だけ正解する → 上がった差・グラフ（古い順の読み上げ）・GK02 が弱い科目で先頭
  await page.clock.fastForward('10:00');
  await takeExam(page, (meta) => meta.startsWith('GK01'));
  await expect(trend(page)).toContainText(/最新 \d+%（\d+ \/ 29問）/);
  await expect(trend(page)).toContainText(/前回より \d+ポイント上がりました/);
  await expect(trend(page).getByRole('img')).toHaveAccessibleName(/^模試の正答率の推移（古い順）: 12\/10 0%（29問）、12\/10 \d+%（29問）$/);
  await expect(trend(page).getByRole('heading', { name: '科目ごと（直近2回）' })).toBeVisible();
  const rows = trend(page).getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('GK02');
  await expect(rows.nth(0)).toContainText('弱い科目');
  await expect(rows.nth(0)).toContainText(/0 \/ \d+問（0%）/);
  await expect(rows.nth(1)).toContainText('GK01');
  await expect(rows.nth(1)).not.toContainText('弱い科目');

  // 1回ずつの数は「これまでの結果」で読める（新しい順）
  await expect(page.getByRole('heading', { name: 'これまでの結果' })).toBeVisible();
  await expect(page.locator('.exam-history__score').last()).toHaveText('0 / 29問（0%）');
});
