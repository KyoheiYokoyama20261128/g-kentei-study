import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, NOW } from './support';

/**
 * 模試の通しのテスト（design.md 7.1・7章の13）。架空の教材（1冊150問）だけを使う。
 * 時計は止めずに進める（page.clock.install。残り時間・時間切れを fastForward で確かめる）。NOW は 2026-12-10(木) 20:00（日本時間）
 */

const ALL_BOOKS = ['GK01', 'GK02', 'GK03', 'GK04', 'GK05', 'GK06'].map((subject) => fakePdf(`${subject}.pdf`, `fake:${subject}`));

const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const correctChoice = (page: Page) => choices(page).filter({ hasText: '一度だけ出す' });
const wrongChoice = (page: Page) => choices(page).filter({ hasText: '何度も出し直す' }).first();
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const timer = (page: Page) => page.getByRole('timer');

async function setUpRunningClock(page: Page): Promise<void> {
  await page.clock.install({ time: NOW });
  await page.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  );
}

/** いまの問題で肢を選び、選んだ印が付くのを待つ */
async function choose(page: Page, which: 'correct' | 'wrong'): Promise<void> {
  const choice = which === 'correct' ? correctChoice(page) : wrongChoice(page);
  await choice.click();
  await expect(choice).toHaveAttribute('aria-pressed', 'true');
}

async function next(page: Page, to: number, total: number): Promise<void> {
  await page.getByRole('button', { name: '次 ›' }).click();
  await expect(title(page)).toHaveText(`${to} / ${total}`);
}

test('29問20分を最後まで解いて、結果と全問の解説が見られる。答えた問題は学習記録に入る', async ({ page }) => {
  await setUpRunningClock(page);
  await importFictionalBooks(page, ALL_BOOKS);

  // ホームの模試のカード → 準備の画面（既定は 29問・20分）
  await page.getByRole('link', { name: /^模試/ }).click();
  await expect(page).toHaveURL(/#\/exam$/);
  await expect(page.getByRole('radio', { name: /29問/ })).toBeChecked();
  await expect(page.getByText('6科目から均等に、教材の PDF の問題だけで出します。')).toBeVisible();
  await page.getByRole('button', { name: '29問・20分で始める' }).click();

  // 模試の画面: 選ぶだけで採点しない。20問正解・6問不正解・3問未回答にする
  await expect(page).toHaveURL(/#\/exam\/run$/);
  await expect(title(page)).toHaveText('1 / 29');
  await expect(timer(page)).toHaveText(/^残り(20:00|19:5\d)$/);
  for (let i = 1; i <= 26; i++) {
    if (i > 1) await next(page, i, 29);
    await choose(page, i <= 20 ? 'correct' : 'wrong');
    await expect(page.getByRole('status')).toHaveCount(0);
    if (i === 2) {
      const flag = page.getByRole('button', { name: '見直す' });
      await flag.click();
      await expect(flag).toHaveAttribute('aria-pressed', 'true');
    }
  }
  await next(page, 27, 29);

  // 問題の一覧（D2）: 答えた・見直す・未回答。番号を押すとその問題へ
  await page.getByRole('button', { name: '問題一覧' }).click();
  const grid = page.getByRole('list', { name: '問題の番号' });
  await expect(page.getByText('答えた 26問・未回答 3問・見直す 1問')).toBeVisible();
  await expect(grid.getByRole('button', { name: '2問目・答えた・見直す' })).toBeVisible();
  await expect(grid.getByRole('button', { name: '29問目・未回答' })).toBeVisible();
  await grid.getByRole('button', { name: '2問目・答えた・見直す' }).click();
  await expect(title(page)).toHaveText('2 / 29');
  await expect(correctChoice(page)).toHaveAttribute('aria-pressed', 'true');

  // 時間は進む。×でホームへ戻っても途中の模試として残る
  await page.clock.fastForward('01:00');
  await expect(timer(page)).toHaveText(/^残り(19:00|18:5\d)$/);
  await page.getByRole('button', { name: /^模試を中断してホームへ/ }).click();
  const card = page.getByRole('link', { name: /^途中の模試があります/ });
  await expect(card).toContainText('2 / 29問目・締め切り 20:20');
  await card.click();
  await expect(title(page)).toHaveText('2 / 29');

  // 終了して採点（確認ダイアログに未回答・見直すの数）
  await page.getByRole('button', { name: '終了して採点' }).click();
  const dialog = page.getByRole('dialog', { name: '終了して採点しますか？' });
  await expect(dialog).toContainText('未回答が 3問、見直すの印が 1問あります。');
  await dialog.getByRole('button', { name: '採点する' }).click();

  // 結果: 得点・科目ごと（5・5・5・5・5・4）・全問の解説
  await expect(page).toHaveURL(/#\/exam\/result\//);
  await expect(page.getByText('29問中 20問 正解（69%）')).toBeVisible();
  await expect(page.getByText('不正解 6問・未回答 3問')).toBeVisible();
  await expect(page.getByText(/^使った時間 1分\d\d秒（制限 20分）$/)).toBeVisible();
  const subjectScores = await page.locator('.exam-subjects__score').allTextContents();
  expect(subjectScores).toHaveLength(6);
  expect(subjectScores.map((text) => Number(/ \/ (\d+)問/.exec(text)?.[1])).sort()).toEqual([4, 5, 5, 5, 5, 5]);

  const items = page.locator('.exam-review__item');
  await expect(items).toHaveCount(29);
  await items.first().locator('summary').click();
  await expect(items.first().getByRole('status')).toHaveText(/正解/);
  await expect(items.first().getByText('総合解説')).toBeVisible();
  await expect(items.first().getByText('○ 正解・あなたの回答')).toBeVisible();
  // 間違い・未回答だけにする → 9問。未回答の問題を開くと正解と解説
  await page.getByRole('radio', { name: /間違い・未回答/ }).check();
  await expect(items).toHaveCount(9);
  await items.last().locator('summary').click();
  await expect(items.last().getByText('未回答', { exact: true }).last()).toBeVisible();
  await expect(items.last().getByText('総合解説')).toBeVisible();

  // 戻ると準備の画面（これまでの結果）。もう一度戻るとホーム。間違いノートに模試で間違えた 6問
  await page.getByRole('button', { name: '模試' }).click();
  await expect(page).toHaveURL(/#\/exam$/);
  await expect(page.getByRole('link', { name: /20 \/ 29問（69%）/ })).toBeVisible();
  await page.getByRole('button', { name: 'ホーム' }).click();
  await expect(page.getByRole('link', { name: /^模試/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /^間違いノート/ })).toContainText('6問');
});

test('閉じても時間が進み、開き直したときに過ぎていれば締め切りで終わる。開いたまま 0 になったら結果へ', async ({ page }) => {
  await setUpRunningClock(page);
  await importFictionalBooks(page, [fakePdf('GK01.pdf', 'fake:GK01')]);

  await page.goto('./#/exam');
  await expect(page.getByText('取り込んだ 1科目（GK01）だけから出します。')).toBeVisible();
  await page.getByRole('button', { name: '29問・20分で始める' }).click();
  await choose(page, 'correct');

  // 閉じている間に 10分進む → 開き直すと残り 10分
  await page.goto('./#/');
  await page.clock.fastForward('10:00');
  await page.goto('./#/exam/run');
  await expect(title(page)).toHaveText('1 / 29');
  await expect(timer(page)).toHaveText(/^残り(10:00|9:5\d)$/);
  // 残り5分から色と文字でも知らせる
  await page.clock.fastForward('05:10');
  await expect(timer(page)).toHaveText(/^残りわずか4:[45]\d$/);

  // 開いたまま 0 になる → 締め切りで終わらせて結果へ
  await page.clock.fastForward('05:00');
  await expect(page).toHaveURL(/#\/exam\/result\//);
  await expect(page.getByText('29問中 1問 正解（3%）')).toBeVisible();
  await expect(page.getByText('時間切れ（制限 20分）')).toBeVisible();

  // もう1つ始めて、閉じている間に締め切りを過ぎる → ホームでは途中の模試にならず、結果の一覧に入る
  await page.goto('./#/exam');
  await page.getByRole('button', { name: '29問・20分で始める' }).click();
  await choose(page, 'wrong');
  await page.goto('./#/');
  await page.clock.fastForward('25:00');
  await page.reload();
  await expect(page.getByRole('link', { name: /^模試/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /^途中の模試があります/ })).toHaveCount(0);
  await page.goto('./#/exam');
  await expect(page.getByRole('link', { name: /0 \/ 29問（0%）/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /1 \/ 29問（3%）/ })).toBeVisible();
});
