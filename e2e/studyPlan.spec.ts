import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, setUp } from './support';

/**
 * 試験日と今日の目標の通しのテスト（design.md 7.1・7章の12）。架空の教材（1冊150問）だけを使う。
 * 時刻は 2026-12-10(木) 20:00（日本時間）。試験日を 12/20 にすると、残りは 10日（12/10〜12/19）で、
 * 目標は復習に使う日を残して 150 ÷ 5 = 30問（残りが少ないときは残りの日数の半分で割る。design.md 2.4 の freshDays）
 */

/** ホームの「試験まで◯日・今日の目標◯問（済◯）」の行（折り返す区切りごとに span に分かれているので、行の p で探す） */
const goal = (page: Page) => page.locator('p').filter({ hasText: /^試験まで/ });
const examDateInput = (page: Page) => page.getByRole('textbox', { name: '試験日' });
const correctChoice = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button').filter({ hasText: '一度だけ出す' });

/** 設定の画面で試験日を入れて、ホームに戻る */
async function setExamDate(page: Page, date: string): Promise<void> {
  await page.goto('./#/settings');
  await examDateInput(page).fill(date);
  await expect(examDateInput(page)).toHaveValue(date);
  await page.goto('./#/');
}

/** ホームの［始める］（すぐに解く。全科目・未回答から10問）で、n問に正解してホームに戻る */
async function answer(page: Page, count: number): Promise<void> {
  await page.getByRole('button', { name: '始める' }).click();
  for (let i = 0; i < count; i++) {
    if (i > 0) await page.getByRole('button', { name: '次へ' }).click();
    await correctChoice(page).click();
    await expect(page.getByRole('status')).toHaveText(/正解/);
  }
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
}

test.describe('時刻を固定して', () => {
  test.beforeEach(async ({ page }) => {
    await setUp(page);
    await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  });

  test('ホームの案内から試験日を入れると、試験までの日数と今日の目標が出て、答えると「済」が増える', async ({ page }) => {
    await page.goto('./#/');
    const prompt = page.getByRole('link', { name: '試験日を設定すると、試験までの日数と今日の目標を出します' });
    await prompt.click();
    await expect(page).toHaveURL(/#\/settings$/);
    // 今日より前の日付は選べない
    await expect(examDateInput(page)).toHaveAttribute('min', '2026-12-10');
    await examDateInput(page).fill('2026-12-20');
    await page.getByRole('button', { name: 'ホーム' }).click();

    await expect(goal(page)).toHaveText('試験まで 10日・今日の目標 30問（済 0）');
    await answer(page, 3);
    await expect(goal(page)).toHaveText('試験まで 10日・今日の目標 30問（済 3）');
    await page.reload();
    await expect(goal(page)).toHaveText('試験まで 10日・今日の目標 30問（済 3）');

    // 試験日を消すと案内に戻る
    await page.goto('./#/settings');
    await page.getByRole('button', { name: '試験日を消す' }).click();
    await expect(examDateInput(page)).toHaveValue('');
    await page.goto('./#/');
    await expect(page.getByRole('link', { name: /^試験日を設定すると/ })).toBeVisible();
    await expect(goal(page)).toHaveCount(0);
  });

  test('前面に戻ったときに日付が変わっていれば、昨日答えた分を除いて出し直す。試験日の当日と過ぎた後は目標を出さない', async ({ page }) => {
    // 残り 2日（12/10・12/11）: 前日は復習に残すので、今日で 150問
    await setExamDate(page, '2026-12-12');
    await expect(goal(page)).toHaveText('試験まで 2日・今日の目標 150問（済 0）');
    await answer(page, 2);
    await expect(goal(page)).toHaveText('試験まで 2日・今日の目標 150問（済 2）');

    // 翌朝にアプリが前面に戻る → 残り 1日・昨日答えた 2問を除いた 148問
    await page.clock.setFixedTime(new Date('2026-12-11T07:00:00+09:00'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(goal(page)).toHaveText('試験まで 1日・今日の目標 148問（済 0）');

    // 試験日の当日・過ぎた後（過ぎたら設定へのリンク）
    await page.clock.setFixedTime(new Date('2026-12-12T07:00:00+09:00'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.getByText('今日は試験日です')).toBeVisible();
    await page.clock.setFixedTime(new Date('2026-12-13T07:00:00+09:00'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.getByRole('link', { name: '試験日が過ぎました。設定で試験日を設定し直してください' }).click();
    await expect(page).toHaveURL(/#\/settings$/);
    await expect(examDateInput(page)).toHaveValue('2026-12-12');
  });

  test('目標の数に届くと「達成」と出る', async ({ page }) => {
    // 残り 160日（〜2027-05-18）: 仕上げの 10日を除いた 150日で割って、目標は 1問
    await setExamDate(page, '2027-05-19');
    await expect(goal(page)).toHaveText('試験まで 160日・今日の目標 1問（済 0）');
    await answer(page, 1);
    await expect(goal(page)).toHaveText('試験まで 160日・今日の目標 1問（済 1・達成）');
  });
});

test.describe('今日のメニュー（PR 18）', () => {
  test.beforeEach(async ({ page }) => {
    await setUp(page);
    await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  });

  const menu = (page: Page) => page.getByRole('region', { name: '今日のメニュー' });
  const wrongChoice = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button').filter({ hasText: '何度も出し直す' }).first();
  const heading = (page: Page) => page.getByRole('heading', { level: 1 });

  test('試験日があると、復習の日が来た問題と今日の目標の残りを1つの演習で解ける', async ({ page }) => {
    await page.goto('./#/');
    // 試験日が無ければ出さない
    await expect(page.getByRole('link', { name: /^試験日を設定すると/ })).toBeVisible();
    await expect(menu(page)).toHaveCount(0);

    await setExamDate(page, '2026-12-20');
    await expect(menu(page)).toContainText('新しい問題 30問');
    await menu(page).getByRole('button', { name: '今日の分を解く' }).click();
    await expect(heading(page)).toHaveText('1 / 30');
    await wrongChoice(page).click();
    await expect(page.getByRole('status')).toHaveText(/不正解/);
    await page.getByRole('button', { name: '演習を中断してホームへ' }).click();

    // 今日始めたメニューの途中は「続きから」で続ける
    await expect(page.getByRole('link', { name: /続きから/ }).filter({ hasText: '今日のメニュー' })).toBeVisible();
    await expect(menu(page)).toHaveCount(0);
    await expect(goal(page)).toHaveText('試験まで 10日・今日の目標 30問（済 1）');

    // 翌朝: 昨日間違えた1問の復習と、149問 ÷ 5日 = 30問
    await page.clock.setFixedTime(new Date('2026-12-11T07:00:00+09:00'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(menu(page)).toContainText('復習 1問＋新しい問題 30問');
    await menu(page).getByRole('button', { name: '今日の分を解く' }).click();
    // 昨日のメニューが途中なので確かめる
    await page.getByRole('dialog', { name: '新しく始めますか？' }).getByRole('button', { name: '始める' }).click();
    await expect(heading(page)).toHaveText('1 / 31');
    // 復習の問題（昨日間違えた 0001。架空の問題の文は「架空のアルゴリズム「みかん法1」について…」）が先に出る
    await expect(page.getByText(/^架空のアルゴリズム「みかん法1」/)).toBeVisible();
  });
});

test('今日のメニューは「すぐに解く」の上に出て、どちらも科目を混ぜて出す（PR 29）', async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01'), fakePdf('second.pdf', 'fake:GK02')]);
  const cards = page.getByRole('heading', { level: 2, name: /^(今日のメニュー|すぐに解く)$/ });
  await expect(cards).toHaveText(['すぐに解く']);
  await setExamDate(page, '2027-01-20');
  await expect(cards).toHaveText(['今日のメニュー', 'すぐに解く']);

  const meta = (subject: string) => page.getByText(new RegExp(`^${subject}・`));
  const expectMixed = async () => {
    for (const subject of ['GK01', 'GK02', 'GK01']) {
      await expect(meta(subject)).toBeVisible();
      await page.getByRole('button', { name: 'とばす' }).click();
    }
    await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  };
  await page.getByRole('button', { name: '始める' }).click();
  await expectMixed();
  // 途中の演習があれば「続きから」が一番上で、今日のメニューはその下（「すぐに解く」は出さない）
  await expect(page.getByRole('link', { name: /続きから/ })).toBeVisible();
  await expect(cards).toHaveText(['今日のメニュー']);
  await page.getByRole('button', { name: '今日の分を解く' }).click();
  await page.getByRole('dialog', { name: '新しく始めますか？' }).getByRole('button', { name: '始める' }).click();
  await expectMixed();
});

test('ホームを開いたまま0時を過ぎると、「今日」が変わって目標を出し直す', async ({ page }) => {
  // 時計を進められるようにして 23:50 から始める（setUp の固定の時計は使わない）
  await page.clock.install({ time: new Date('2026-12-10T23:50:00+09:00') });
  await page.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  );
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await setExamDate(page, '2026-12-20');
  await expect(goal(page)).toHaveText('試験まで 10日・今日の目標 30問（済 0）');
  await answer(page, 1);
  await expect(goal(page)).toHaveText('試験まで 10日・今日の目標 30問（済 1）');

  // 0時を過ぎる（0時の予約で読み直す）→ 残り 9日・昨日答えた 1問を除いた 149問 ÷ 5 = 30問
  await page.clock.fastForward('15:00');
  await expect(goal(page)).toHaveText('試験まで 9日・今日の目標 30問（済 0）');
});
