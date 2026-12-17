import { expect, test, type Page } from '@playwright/test';
import { fictionalPackText } from '../src/testing/fictionalPack';
import { bookCard, choosePacks, choosePdfs, fakePdf, packFile, setUp } from './support';

/**
 * 問題の追加（design.md 4.8・7.1）。架空の追加問題ファイルを取り込んで解き、記号の重なりを断る。
 * 追加問題ファイルの中身はテストの中で作る（src/testing/fictionalPack.ts。`*.gkq.json` はリポジトリに置かない）
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
});

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const matching = (page: Page) => page.locator('.setup-matching');
const correctChoice = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button').filter({ hasText: '一度だけ出す' });
const packRows = (page: Page) => page.getByRole('list', { name: '追加問題', exact: true }).getByRole('listitem');
/** 出題条件（S2）の「出どころ」のラジオボタン */
const source = (page: Page, name: string) => page.getByRole('group', { name: '出どころ' }).getByRole('radio', { name, exact: true });

/** 記号 T1 の架空の追加問題ファイルとは別のファイル（packId が違う） */
const OTHER_PACK_ID = '0f6b2d1e-8c3a-4e5f-a7b9-1d2c3e4f5a6b';

test('教材と一緒に追加問題ファイルを取り込み、追加した問題だけを解ける。設定で一覧・削除できる', async ({ page }) => {
  await page.goto('./#/import');
  await choosePdfs(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await choosePacks(page, [packFile('T1.gkq.json', fictionalPackText({ count: 6 })), packFile('broken.gkq.json', '{ これは JSON ではない')]);

  // 追加問題ファイルごとの結果（見出しは記号と名前）
  const pack = bookCard(page, 'T1 架空の教科書 T1');
  await expect(pack).toContainText('追加問題ファイル・T1.gkq.json');
  await expect(pack).toContainText('6問中6問');
  await expect(pack).toContainText('全問読めました');

  // 読めないファイルは理由だけを出し、保存する数に入れない
  const broken = bookCard(page, 'broken.gkq.json');
  await expect(broken).toContainText('保存できません');
  await expect(broken.getByRole('listitem')).toHaveText(['JSON として読めませんでした']);
  await broken.getByRole('button', { name: 'broken.gkq.json を外す' }).click();
  await expect(broken).toHaveCount(0);

  await page.getByRole('button', { name: '保存する（1冊・追加1件・156問）' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByText('1冊・追加1件・156問を保存しました')).toBeVisible();

  // 出題条件: 追加問題ファイルがあるときだけ「出どころ」を出す
  await page.goto('./#/quiz/new');
  await expect(source(page, 'すべて')).toBeChecked();
  await expect(matching(page)).toHaveText('該当 156問（このうち 10問を出します）');
  await source(page, '教材だけ').check();
  await expect(matching(page)).toHaveText('該当 150問（このうち 10問を出します）');
  await source(page, '追加だけ').check();
  await expect(source(page, '追加だけ')).toBeChecked();
  await expect(matching(page)).toHaveText('該当 6問（すべて出します）');
  await page.getByRole('button', { name: '6問で始める' }).click();

  // 演習: 追加した問題には「追加」の印。答えると、もとにした箇所が解説に出る
  await expect(heading(page)).toHaveText('1 / 6');
  await expect(page.locator('.quiz__meta .quiz__added')).toHaveText('追加');
  await correctChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/正解/);
  await expect(page.getByText(/^もとにした箇所: 架空の教科書 第[12]章（p\.1[1-6]）$/)).toBeVisible();
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();

  // 設定: 取り込んだ追加問題ファイルと、次に作るファイルの記号
  await page.goto('./#/settings');
  await expect(packRows(page)).toHaveCount(1);
  await expect(packRows(page).first()).toContainText('T1 架空の教科書 T1');
  await expect(packRows(page).first()).toContainText('6問・12/10 取り込み');
  await expect(page.getByText('次に作るファイルの記号: T2')).toBeVisible();

  // 削除すると一覧から消える。回答の記録は残るので、T1 は次に作るファイルの記号にしない（前の回答が別の問題に結びつかないように）
  await page.getByRole('button', { name: 'T1 を削除' }).click();
  const dialog = page.getByRole('dialog', { name: 'T1 の追加問題を削除しますか？' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '削除する' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(packRows(page)).toHaveCount(0);
  await expect(page.getByText('取り込んだ追加問題ファイルはありません。次に作るファイルの記号: T2')).toBeVisible();

  // 追加問題ファイルが無くなると「出どころ」は出さない
  await page.goto('./#/quiz/new');
  await expect(matching(page)).toHaveText('該当 150問（このうち 10問を出します）');
  await expect(page.getByRole('group', { name: '出どころ' })).toHaveCount(0);
});

test('同じファイルを取り込み直すと置き換わる。取り込み済みの記号を使う別のファイルは断る', async ({ page }) => {
  await page.goto('./#/import');
  await choosePacks(page, [packFile('T1.gkq.json', fictionalPackText({ count: 6 }))]);
  await page.getByRole('button', { name: '保存する（追加1件・6問）' }).click();
  await expect(page.getByText('追加1件・6問を保存しました')).toBeVisible();

  // 同じファイル（packId が同じ）の新しい版は、そのファイルの問題を置き換える
  await page.goto('./#/import');
  await choosePacks(page, [packFile('T1-new.gkq.json', fictionalPackText({ count: 8 }))]);
  await expect(bookCard(page, 'T1 架空の教科書 T1')).toContainText('8問中8問');
  await page.getByRole('button', { name: '保存する（追加1件・8問）' }).click();
  await expect(page.getByText('追加1件・8問を保存しました')).toBeVisible();
  await page.goto('./#/settings');
  await expect(packRows(page)).toHaveCount(1);
  await expect(packRows(page).first()).toContainText('8問');

  // 別のファイルが同じ記号 T1 を使っていれば保存しない（記号の重なりを断る）
  await page.goto('./#/import');
  await choosePacks(page, [packFile('other.gkq.json', fictionalPackText({ packId: OTHER_PACK_ID, title: '別の架空の教科書' }))]);
  const other = bookCard(page, 'T1 別の架空の教科書');
  await expect(other).toContainText('保存できません');
  await expect(other.getByRole('listitem')).toHaveText(['記号 T1 は取り込み済みのほかのファイルが使っています。別の記号で作り直してください']);
  await expect(page.getByRole('button', { name: '保存できる教材がありません' })).toBeDisabled();

  // 同じ一度の選択で記号が重なる2つのファイルは、どちらも保存しない
  await other.getByRole('button', { name: 'other.gkq.json を外す' }).click();
  await choosePacks(page, [
    packFile('a.gkq.json', fictionalPackText({ packId: OTHER_PACK_ID, code: 'T2', title: '架空の教科書 甲' })),
    packFile('b.gkq.json', fictionalPackText({ packId: '5e4d3c2b-1a09-4f8e-9d7c-6b5a49382716', code: 'T2', title: '架空の教科書 乙' })),
  ]);
  for (const title of ['T2 架空の教科書 甲', 'T2 架空の教科書 乙']) {
    await expect(bookCard(page, title)).toContainText('同じ記号（T2）か同じファイルが2つあります。どちらも保存しないので、どちらかを外してください');
  }
  await expect(page.getByRole('button', { name: '保存できる教材がありません' })).toBeDisabled();
  await bookCard(page, 'T2 架空の教科書 乙').getByRole('button', { name: 'b.gkq.json を外す' }).click();
  await expect(bookCard(page, 'T2 架空の教科書 甲')).not.toContainText('どちらも保存しない');
  await page.getByRole('button', { name: '保存する（追加1件・6問）' }).click();
  await expect(page.getByText('追加1件・6問を保存しました')).toBeVisible();

  await page.goto('./#/settings');
  await expect(packRows(page)).toHaveCount(2);
  await expect(page.getByText('次に作るファイルの記号: T3')).toBeVisible();
});
