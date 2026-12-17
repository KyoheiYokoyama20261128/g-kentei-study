import { expect, test, type Page } from '@playwright/test';
import { fictionalPackText } from '../src/testing/fictionalPack';
import { fictionalPdf } from './fictionalPdf';
import { bookCard, choosePacks, choosePdfs, packFile, setUp } from './support';

/**
 * 本番ビルドでのオフライン（design.md 5.5・7.1。playwright.config.ts の preview の project で動く）。
 * アプリ本体は Service Worker のキャッシュから開き、問題と記録は IndexedDB から読むので、取り込んだ後は通信が無くても解ける。
 * pdf.js はキャッシュに入れないので、取り込みには接続が要る。PDF はテストの中で架空の教材から作る（e2e/fictionalPdf.ts）
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
  await page.goto('./');
  // Service Worker がアプリ本体をキャッシュし終え、このページを受け持つまで待つ
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller === null) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
    }
  });
});

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');

test('取り込んだ後は、通信を切って開き直しても演習できる', async ({ page, context }) => {
  // 取り込み（本物の pdf.js で PDF を読む。接続が要る）
  await page.goto('./#/import');
  await choosePdfs(page, [fictionalPdf('GK03')]);
  await expect(bookCard(page, 'GK03 ディープラーニング基礎・要素技術')).toContainText('150問中150問', { timeout: 60_000 });
  await page.getByRole('button', { name: '保存する（1冊・150問）' }).click();
  await expect(page.getByText('1冊・150問を保存しました')).toBeVisible();

  // 通信を切って開き直す → ホーム（Service Worker のキャッシュ）と科目の問題数（IndexedDB）
  await context.setOffline(true);
  await page.reload();
  await expect(heading(page)).toHaveText('G検定 学習');
  await expect(page.getByText('0 / 150問')).toBeVisible();

  // 「すぐに解く」→ 答える → 次へ → ×で閉じる → 続きから
  await page.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 10');
  await choices(page).filter({ hasText: '一度だけ出す' }).click();
  await expect(page.getByRole('status')).toHaveText(/正解/);
  await page.getByRole('button', { name: '次へ' }).click();
  await expect(heading(page)).toHaveText('2 / 10');
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(page.getByRole('link', { name: /続きから/ })).toContainText('2 / 10');

  // 遅れて読み込む画面（設定・学習診断）も開ける
  await page.goto('./#/stats');
  await expect(heading(page)).toHaveText('学習診断');
  await page.goto('./#/settings');
  await expect(heading(page)).toHaveText('設定');

  // 開き直しても記録が残っている
  await page.reload();
  await page.goto('./');
  await expect(page.getByText('1 / 150問')).toBeVisible();
});

test('通信が無いときに PDF を取り込もうとすると、接続が必要だと知らせる。追加問題ファイルは取り込める', async ({ page, context }) => {
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('link', { name: '教材を取り込む' }).click();
  await expect(heading(page)).toHaveText('教材の取り込み');

  // ［PDF を選ぶ］を押すと、選ぶ前に知らせる
  await page.getByText('PDF を選ぶ').click();
  await expect(page.getByText('取り込みにはインターネット接続が必要です（教材は送信しません）')).toBeVisible();

  // （選べてしまったときも）pdf.js を読み込めないので、その冊に理由を出す
  await choosePdfs(page, [fictionalPdf('GK01')]);
  await expect(bookCard(page, 'fictional-GK01.pdf')).toContainText('取り込みにはインターネット接続が必要です（教材は送信しません）');

  // 追加問題ファイルは pdf.js を使わないので、通信が無くても取り込める（design.md 4.8）
  await choosePacks(page, [packFile('T1.gkq.json', fictionalPackText({ count: 6 }))]);
  await expect(bookCard(page, 'T1 架空の教科書 T1')).toContainText('6問中6問');
  await page.getByRole('button', { name: '保存する（追加1件・6問）' }).click();
  await expect(page.getByText('追加1件・6問を保存しました')).toBeVisible();
});
