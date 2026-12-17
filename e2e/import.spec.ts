import { expect, test } from '@playwright/test';
import { bookCard, choosePdfs, fakePdf, importFictionalBooks, setUp } from './support';

test.beforeEach(async ({ page }) => {
  await setUp(page);
});

test('架空の教材を選ぶと冊ごとの結果が出て、保存するとホームに科目ごとの問題数が出る', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: '教材を取り込む' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '教材の取り込み' })).toBeVisible();
  await expect(page.getByText('教材はどこにも送りません')).toBeVisible();

  await choosePdfs(page, [fakePdf('first.pdf', 'fake:GK01'), fakePdf('second.pdf', 'fake:GK02:problems'), fakePdf('book.pdf', '')]);

  // 全問合格の冊
  const complete = bookCard(page, 'GK01 人工知能の基礎・歴史・動向');
  await expect(complete).toContainText('150問中150問');
  await expect(complete).toContainText('全問読めました');

  // 問題のある冊: 番号と理由だけ（教材の文は出さない）
  const partial = bookCard(page, 'GK02 機械学習・数理統計');
  await expect(partial).toContainText('150問中148問');
  await expect(partial).toContainText('読めなかった2問は保存しません');
  await expect(partial.getByRole('listitem')).toHaveText([
    '0041 肢ごとの解説がア〜エの4つそろっていません',
    '0107 正答と【正】の肢が違います',
  ]);

  // 科目が分からない冊は、選ぶまで保存する冊に入らない
  const unknown = bookCard(page, 'book.pdf');
  await expect(unknown).toContainText('科目が分かりませんでした');
  const save = page.getByRole('button', { name: '保存する（2冊・298問）' });
  await expect(save).toBeEnabled();
  await unknown.getByLabel('科目を選ぶ').selectOption('GK03');
  await expect(bookCard(page, 'GK03 ディープラーニング基礎・要素技術')).toContainText('150問中150問');

  await page.getByRole('button', { name: '保存する（3冊・448問）' }).click();

  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByText('3冊・448問を保存しました')).toBeVisible();
  const subjects = page.getByRole('heading', { name: '科目' }).locator('xpath=..').getByRole('listitem');
  await expect(subjects).toHaveCount(6);
  // 科目のカード: 答えた問題 / 取り込んだ問題と正答率（まだ答えていないので「—」）
  await expect(subjects.nth(0)).toContainText('GK01 人工知能の基礎・歴史・動向');
  await expect(subjects.nth(0)).toContainText('0 / 150問');
  await expect(subjects.nth(0)).toContainText('正答率 —');
  await expect(subjects.nth(1)).toContainText('0 / 148問');
  await expect(subjects.nth(1)).toContainText('2問を読めませんでした');
  await expect(subjects.nth(2)).toContainText('0 / 150問');
  await expect(subjects.nth(3)).toContainText('未取り込み');

  // 再読み込みしても残っている（IndexedDB）。保存の知らせはもう出ない
  await page.reload();
  await expect(subjects.nth(0)).toContainText('0 / 150問');
  await expect(page.getByText('3冊・448問を保存しました')).toHaveCount(0);
});

test('開けない・教材でない・同じ科目が2冊のときは、保存する冊を分けて出す', async ({ page }) => {
  await page.goto('./#/import');
  await choosePdfs(page, [
    fakePdf('locked.pdf', 'fake:broken'),
    fakePdf('other.pdf', 'fake:empty'),
    fakePdf('one.pdf', 'fake:GK01'),
    fakePdf('two.pdf', 'fake:GK01'),
  ]);

  await expect(bookCard(page, 'locked.pdf')).toContainText('PDF を開けませんでした（パスワード付きの PDF は読めません）');
  await expect(bookCard(page, /^GK02 /)).toContainText('教材の PDF として読めませんでした');

  const cards = bookCard(page, 'GK01 人工知能の基礎・歴史・動向');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText('同じ科目（GK01）が2冊あります。この冊を保存します');
  await expect(cards.nth(1)).toContainText('同じ科目（GK01）が2冊あります。この冊は保存しません');
  await expect(page.getByRole('button', { name: '保存する（1冊・150問）' })).toBeEnabled();

  // 後から選んだ冊を使う
  await cards.nth(1).getByRole('button', { name: 'こちらを保存する' }).click();
  await expect(cards.nth(1)).toContainText('この冊を保存します');
  await expect(cards.nth(0)).toContainText('この冊は保存しません');

  // 外すと、同じ科目の知らせは消える
  await cards.nth(0).getByRole('button', { name: 'one.pdf を外す' }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards).not.toContainText('同じ科目');
});

test('「正答：」が1つも読めない冊は、見つかった数と調査用の情報（数と字の種類だけ）を出す', async ({ page }) => {
  await page.goto('./#/import');
  await choosePdfs(page, [fakePdf('noanswer.pdf', 'fake:GK06:noanswer')]);

  const card = bookCard(page, /^GK06 /);
  await expect(card).toContainText('150問見つかりましたが、正しく読めた問題がありません');
  await expect(card).toContainText('0001 ページの「正答：」の数が問題の数と合いません');
  await expect(page.getByRole('button', { name: '保存できる教材がありません' })).toBeDisabled();

  await card.getByText('調査用の情報（教材の文は含みません）').click();
  const debug = card.locator('.import-book__debug');
  await expect(debug).toContainText('2ページ: 問題2・「正答：」0');
  await expect(debug).toContainText('右の先頭: カ ： 【');
  // 教材の文（架空の問題の文）は出さない
  await expect(debug).not.toContainText('架空');
  await expect(debug).not.toContainText('みかん');
});

test('オフラインで「PDF を選ぶ」を押すと、インターネット接続が必要だと出す', async ({ page, context }) => {
  await page.goto('./#/import');
  await expect(page.getByRole('heading', { level: 1, name: '教材の取り込み' })).toBeVisible();
  await context.setOffline(true);
  await page.getByText('PDF を選ぶ', { exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('取り込みにはインターネット接続が必要です（教材は送信しません）');
});

test('設定の画面で冊を削除すると、ホームでその科目が未取り込みになる', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('a.pdf', 'fake:GK01'), fakePdf('b.pdf', 'fake:GK02')]);

  await page.getByRole('link', { name: '設定', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '設定' })).toBeVisible();
  const rows = page.getByRole('list', { name: '取り込んだ教材' }).getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('GK01 人工知能の基礎・歴史・動向');
  await expect(rows.nth(0)).toContainText('150問・12/10 取り込み');

  await page.getByRole('button', { name: 'GK01 を削除' }).click();
  const dialog = page.getByRole('dialog', { name: 'GK01 の問題を削除しますか？' });
  await expect(dialog).toContainText('回答の記録は残り');
  await dialog.getByRole('button', { name: '削除する' }).click();
  await expect(dialog).toBeHidden();
  await expect(rows).toHaveCount(1);

  await page.getByRole('button', { name: 'ホーム' }).click();
  const subjects = page.getByRole('heading', { name: '科目' }).locator('xpath=..').getByRole('listitem');
  await expect(subjects.nth(0)).toContainText('未取り込み');
  await expect(subjects.nth(1)).toContainText('0 / 150問');
});
