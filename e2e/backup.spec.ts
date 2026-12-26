import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, NOW, setUp } from './support';

/**
 * バックアップの通しのテスト（design.md 7.1・7章の11）。架空の教材だけを使う。
 * 完了の条件: 書き出したファイルに教材が入っていない・読み込みで元に戻せる。
 * Chromium（Linux）には共有シートが無いので、書き出しはダウンロードになる
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
});

const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const correctChoice = (page: Page) => choices(page).filter({ hasText: '一度だけ出す' });
const wrongChoice = (page: Page) => choices(page).filter({ hasText: '何度も出し直す' }).first();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const reviewLink = (page: Page, name: string) => page.getByRole('region', { name: '今日の復習' }).getByRole('link', { name: new RegExp(`^${name}`) });
const backupSection = (page: Page) => page.getByRole('region', { name: 'バックアップ' });

/** 1問目を間違え、2問目を正解して ☆ を付け、×でホームに戻る */
async function answerTwo(page: Page): Promise<void> {
  await page.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 10');
  await wrongChoice(page).click();
  await page.getByRole('button', { name: '次へ' }).click();
  await expect(heading(page)).toHaveText('2 / 10');
  await correctChoice(page).click();
  await page.getByRole('button', { name: 'ブックマーク' }).click();
  await expect(page.getByRole('button', { name: 'ブックマーク' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(reviewLink(page, '間違いノート')).toContainText('1問');
}

/** 設定の画面で書き出し、ダウンロードしたファイルの場所と中身を返す */
async function exportBackup(page: Page): Promise<{ path: string; json: string }> {
  await page.goto('./#/settings');
  const downloading = page.waitForEvent('download');
  await backupSection(page).getByRole('button', { name: '書き出す' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('g-kentei-study-backup-20261210-2000.json');
  await expect(backupSection(page).getByRole('status')).toHaveText(
    '「g-kentei-study-backup-20261210-2000.json」をダウンロードしました（回答 2件・ブックマーク 1件）',
  );
  const path = await download.path();
  return { path, json: await readFile(path, 'utf8') };
}

/** 設定の画面で「読み込む」からファイルを選ぶ */
async function chooseBackup(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
  const choosing = page.waitForEvent('filechooser');
  await backupSection(page).getByRole('button', { name: '読み込む' }).click();
  await (await choosing).setFiles(file);
}

test('書き出したファイルに教材は入っていない。読み込むと書き出したときの記録と設定に戻る', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await answerTwo(page);
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: '大', exact: true }).check();
  await page.getByRole('textbox', { name: '試験日' }).fill('2027-03-01');

  const { path, json } = await exportBackup(page);
  // 学習記録と設定だけ。問題の文・選択肢・解説・分類（架空の教材の文字）は入っていない
  const root = JSON.parse(json);
  expect(Object.keys(root).sort()).toEqual(['answerMarks', 'answers', 'app', 'bookmarks', 'certification', 'exportedAt', 'schemaVersion', 'settings']);
  // 時刻は固定なので2つの回答は同じ時刻（並びは ID の順で決まる）。順には頼らずに確かめる
  expect(root.answers.map((a: { questionId: string }) => a.questionId).sort()).toEqual(['GK01-0001', 'GK01-0002']);
  expect(root.bookmarks).toEqual([{ questionId: 'GK01-0002', bookmarked: true, updatedAt: NOW.toISOString() }]);
  expect(root.answerMarks).toEqual([]);
  expect(root.settings).toEqual({ shuffleChoices: true, fontSize: 'large', examDate: '2027-03-01' });
  for (const text of ['架空', 'みかん法', '一度だけ出す', '"stem"', '"choices"', '"overallExplanation"']) expect(json).not.toContain(text);

  // 書き出した後に記録と設定が変わる
  await page.getByRole('radio', { name: '特大' }).check();
  await page.getByRole('button', { name: '試験日を消す' }).click();
  await page.goto('./#/');
  await page.getByRole('link', { name: /続きから/ }).click();
  await expect(heading(page)).toHaveText('2 / 10');
  await page.getByRole('button', { name: 'ブックマーク' }).click();
  await expect(page.getByRole('button', { name: 'ブックマーク' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: '次へ' }).click();
  await wrongChoice(page).click();
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(reviewLink(page, '間違いノート')).toContainText('2問');
  await expect(reviewLink(page, 'ブックマーク')).toContainText('0問');

  // 読み込む → 中身を確かめる確認ダイアログ → 置き換える
  await page.goto('./#/settings');
  await chooseBackup(page, path);
  const dialog = page.getByRole('dialog', { name: 'バックアップを読み込みますか？' });
  await expect(dialog).toContainText('今の学習の記録（回答・ブックマーク）と設定は消え');
  await expect(dialog).toContainText('2026/12/10 20:00 に書き出したもので、回答 2件・ブックマーク 1件です。');
  await dialog.getByRole('button', { name: '読み込む' }).click();
  await expect(dialog).toBeHidden();
  await expect(backupSection(page).getByRole('status')).toHaveText('バックアップを読み込みました（回答 2件・ブックマーク 1件）');
  await expect(page.getByRole('radio', { name: '大', exact: true })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-font-size', 'large');
  await expect(page.getByRole('textbox', { name: '試験日' })).toHaveValue('2027-03-01');

  // 書き出したときの記録に戻っている（再読み込みしても）
  await page.goto('./#/');
  await expect(reviewLink(page, '間違いノート')).toContainText('1問');
  await expect(reviewLink(page, 'ブックマーク')).toContainText('1問');
  await page.reload();
  await expect(reviewLink(page, '間違いノート')).toContainText('1問');
  await expect(reviewLink(page, 'ブックマーク')).toContainText('1問');
});

test('別の端末（保存が空）でも読み込め、教材を取り込むと記録が問題に結びつく', async ({ page, browser }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await answerTwo(page);
  const { path } = await exportBackup(page);

  // 新しい端末（保存領域が別の、まっさらなブラウザ）
  const { baseURL, viewport, locale, timezoneId, isMobile, hasTouch } = test.info().project.use;
  const other = await browser.newContext({ baseURL, viewport, locale, timezoneId, isMobile, hasTouch });
  const fresh = await other.newPage();
  await setUp(fresh);
  await fresh.goto('./#/settings');
  await chooseBackup(fresh, path);
  await fresh.getByRole('dialog', { name: 'バックアップを読み込みますか？' }).getByRole('button', { name: '読み込む' }).click();
  await expect(backupSection(fresh).getByRole('status')).toHaveText('バックアップを読み込みました（回答 2件・ブックマーク 1件）');

  // 教材が無いうちは問題が無いので数えない。取り込むと結びつく
  await importFictionalBooks(fresh, [fakePdf('first.pdf', 'fake:GK01')]);
  await expect(fresh.getByRole('link', { name: /^GK01 / })).toContainText('2 / 150問');
  await expect(reviewLink(fresh, '間違いノート')).toContainText('1問');
  await expect(reviewLink(fresh, 'ブックマーク')).toContainText('1問');
  await other.close();
});

test('読めないファイル・ほかのアプリのファイルは、確認を出さずに理由を出し、何も変えない', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await answerTwo(page);
  await page.goto('./#/settings');

  await chooseBackup(page, { name: 'other.json', mimeType: 'application/json', buffer: Buffer.from('{"schemaVersion":7,"checklists":[]}') });
  await expect(backupSection(page).getByRole('alert')).toHaveText('このアプリのバックアップファイルではありません');
  await chooseBackup(page, { name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"g-kentei-study",') });
  await expect(backupSection(page).getByRole('alert')).toHaveText('バックアップファイルを読み込めませんでした。ファイルが壊れているか、形式が違います');
  await chooseBackup(page, { name: 'newer.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"g-kentei-study","schemaVersion":99}') });
  await expect(backupSection(page).getByRole('alert')).toContainText('新しいバージョンのアプリで書き出したファイルです');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('./#/');
  await expect(reviewLink(page, '間違いノート')).toContainText('1問');
  await expect(reviewLink(page, 'ブックマーク')).toContainText('1問');
});

test('答えてから7日バックアップしていないとホームで知らせ、書き出すと消える（PR 18）', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await answerTwo(page);
  const reminder = page.getByRole('link', { name: 'まだバックアップを書き出していません。設定から書き出せます' });
  await expect(reminder).toHaveCount(0);

  // 7日後に前面に戻ると知らせる
  await page.clock.setFixedTime(new Date('2026-12-17T20:00:00+09:00'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await reminder.click();
  await expect(page).toHaveURL(/#\/settings$/);
  await expect(backupSection(page).getByText('前回の書き出し: まだありません')).toBeVisible();

  const downloading = page.waitForEvent('download');
  await backupSection(page).getByRole('button', { name: '書き出す' }).click();
  await downloading;
  await expect(backupSection(page).getByText('前回の書き出し: 2026/12/17 20:00')).toBeVisible();
  // 再読み込みしても残り、書き出した後に答えていなければホームで知らせない
  await page.reload();
  await expect(backupSection(page).getByText('前回の書き出し: 2026/12/17 20:00')).toBeVisible();
  await page.goto('./#/');
  await expect(page.getByRole('region', { name: '今日の復習' })).toBeVisible();
  await expect(page.getByRole('link', { name: /バックアップ/ })).toHaveCount(0);
});
