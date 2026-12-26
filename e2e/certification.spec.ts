import { expect, test, type Page } from '@playwright/test';
import { fictionalPackText } from '../src/testing/fictionalPack';
import { choosePacks, expectSaved, fakePdf, importFictionalBooks, packFile, setUp } from './support';

/** 資格の切り替え（G検定 ↔ 情報セキュリティマネジメント試験。design.md 5.3 D3・PR 35）。問題はすべて架空のもの */

test.beforeEach(async ({ page }) => {
  await setUp(page);
});

const SG = '情報セキュリティマネジメント試験';
const heading = (page: Page) => page.getByRole('heading', { level: 1 });

async function switchTo(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: '資格', exact: true }).click();
  await page.getByRole('dialog', { name: '資格を切り替える' }).getByRole('button', { name }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('切り替えて問題を取り込み、解ける。G検定の問題・記録とは混ざらず、開き直しても同じ資格で始まる', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await expect(heading(page)).toHaveText('G検定 学習');

  // いまの資格を選ぶと閉じるだけ
  await page.getByRole('button', { name: '資格', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'G検定' })).toContainText('いまの資格');
  await page.getByRole('dialog').getByRole('button', { name: 'G検定' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(heading(page)).toHaveText('G検定 学習');

  await switchTo(page, SG);
  await expect(heading(page)).toHaveText('情報セキュリティ');
  await expect(page).toHaveTitle('情報セキュリティ');
  await expect(page.getByRole('heading', { name: '問題がまだありません' })).toBeVisible();

  // 取り込み: PDF の欄は無い。G検定のファイルは断る
  await page.getByRole('link', { name: '問題を取り込む' }).click();
  await expect(heading(page)).toHaveText('問題の取り込み');
  await expect(page.getByText('PDF を選ぶ')).toHaveCount(0);
  await choosePacks(page, [packFile('T1.gkq.json', fictionalPackText({ code: 'T1' }))]);
  await expect(page.getByRole('listitem').filter({ hasText: 'T1.gkq.json' })).toContainText('保存できません');
  await page.getByRole('button', { name: 'T1.gkq.json を外す' }).click();
  await choosePacks(page, [packFile('S1.gkq.json', fictionalPackText({ code: 'S1', count: 12 }))]);
  await page.getByRole('button', { name: '保存する（追加1件・12問）' }).click();
  await expectSaved(page, '追加1件・12問を保存しました');

  // ホームは SG の科目。出題条件に「出どころ」は無い
  await expect(page.getByText('SG06')).toBeVisible();
  await expect(page.getByText('GK01')).toHaveCount(0);
  await page.goto('./#/quiz/new');
  await expect(page.locator('.setup-matching')).toHaveText('該当 12問（このうち 10問を出します）');
  await expect(page.getByRole('group', { name: '出どころ' })).toHaveCount(0);
  await page.getByRole('button', { name: '10問で始める' }).click();
  await expect(heading(page)).toHaveText('1 / 10');
  await expect(page.locator('.quiz__meta .quiz__added')).toHaveCount(0);
  await page.getByRole('list', { name: '選択肢' }).getByRole('button').first().click();
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(page.getByRole('button', { name: /続きから/ }).or(page.getByRole('link', { name: /続きから/ })).first()).toBeVisible();

  // 開き直しても同じ資格
  await page.reload();
  await expect(heading(page)).toHaveText('情報セキュリティ');

  // G検定に戻ると、途中の演習も SG の科目も無い
  await switchTo(page, 'G検定');
  await expect(heading(page)).toHaveText('G検定 学習');
  await expect(page.getByText('GK01').first()).toBeVisible();
  await expect(page.getByText('SG01')).toHaveCount(0);
  await expect(page.getByText('続きから')).toHaveCount(0);
});

test('試験日は資格ごと。模試は本番の比で出し、科目ごとの得点が出る', async ({ page }) => {
  await page.goto('./#/');
  await switchTo(page, SG);
  await page.goto('./#/import');
  await choosePacks(page, [packFile('S1.gkq.json', fictionalPackText({ code: 'S1', count: 60 }))]);
  await page.getByRole('button', { name: /^保存する（/ }).click();
  await expectSaved(page, /を保存しました$/);

  await page.goto('./#/settings');
  await expect(page.getByText('次に作るファイルの記号: S2')).toBeVisible();
  await page.getByRole('textbox', { name: /試験日/ }).fill('2027-02-28');
  await page.goto('./#/');
  await expect(page.getByRole('link', { name: /^模試/ })).toContainText('15問・30分から');
  await page.goto('./#/exam');
  await expect(page.getByRole('radio', { name: /15問/ })).toBeChecked();
  await page.getByRole('button', { name: '15問・30分で始める' }).click();
  await page.getByRole('button', { name: '終了して採点' }).click();
  await page.getByRole('dialog', { name: '終了して採点しますか？' }).getByRole('button', { name: '採点する' }).click();
  const subjects = page.getByRole('region', { name: '科目ごと' }).getByRole('listitem');
  await expect(subjects).toHaveCount(6);
  await expect(subjects.last()).toContainText('SG06');
  await expect(subjects.last()).toContainText('0 / 3問');

  await page.goto('./#/');
  await switchTo(page, 'G検定');
  await page.goto('./#/settings');
  await expect(page.getByRole('textbox', { name: /試験日/ })).toHaveValue('');
});
