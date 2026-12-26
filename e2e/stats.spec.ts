import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, NOW, setUp } from './support';

/**
 * 学習診断の通しのテスト（design.md 7.1・7章の14）。架空の教材だけを使う。
 * 架空の教材は1冊150問で、番号 1〜30 が「架空の大分類A」、31〜60 が「架空の大分類B」…（5つ × 30問）。
 * 難易度は番号の1の位で 1〜3 基礎・4〜8 標準・9〜0 応用。正解の肢は「…一度だけ出す手法である。」（src/testing/fictionalTextbook.ts）
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
});

const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const correctChoice = (page: Page) => choices(page).filter({ hasText: '一度だけ出す' });
const wrongChoice = (page: Page) => choices(page).filter({ hasText: '何度も出し直す' }).first();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const recommendations = (page: Page) => page.getByRole('region', { name: '次にやるべき分野' }).getByRole('listitem');
const subjectRow = (page: Page, subject: string) => page.getByRole('region', { name: '科目ごと' }).getByRole('group').filter({ hasText: subject });
const difficultyRows = (page: Page) => page.getByRole('region', { name: '難易度ごと' }).getByRole('listitem');

test('答えた分野の正答率と次にやるべき分野が出て、提案からその分野の演習を始められる', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('GK01.pdf', 'fake:GK01'), fakePdf('GK02.pdf', 'fake:GK02')]);

  // まだ答えていない: 未回答の多い分野から（同じ数なら科目 → 大分類の順）
  await page.getByRole('link', { name: /^学習診断/ }).click();
  await expect(page).toHaveURL(/#\/stats$/);
  await expect(heading(page)).toHaveText('学習診断');
  await expect(page.getByText('まだ回答がありません。未回答の多い分野から出します。')).toBeVisible();
  await expect(recommendations(page)).toHaveCount(3);
  await expect(recommendations(page).nth(0)).toContainText('GK01 基礎・歴史');
  await expect(recommendations(page).nth(0)).toContainText('架空の大分類A');
  await expect(recommendations(page).nth(0)).toContainText('未回答 30問');
  await expect(subjectRow(page, 'GK02')).toContainText('—');
  await page.getByRole('button', { name: 'ホーム' }).click();

  // 出題条件（順番どおり）で GK01 の 0001〜0010（大分類A）を、4問正解・6問不正解にする（「すぐに解く」は科目を混ぜて出すため）
  await page.getByRole('link', { name: /^GK01/ }).click();
  await page.getByRole('button', { name: '10問で始める' }).click();
  for (let i = 1; i <= 10; i++) {
    await expect(heading(page)).toHaveText(`${i} / 10`);
    await (i <= 4 ? correctChoice(page) : wrongChoice(page)).click();
    await expect(page.getByRole('status')).toHaveText(i <= 4 ? /正解/ : /不正解/);
    await page.getByRole('button', { name: i < 10 ? '次へ' : '結果を見る' }).click();
  }
  await expect(page.getByText('10問中 4問 正解（40%）')).toBeVisible();
  await page.getByRole('link', { name: 'ホームへ' }).click();

  // 回答済みが5問以上で正答率が低い分野が先。残りは未回答の多い分野
  await page.getByRole('link', { name: /^学習診断/ }).click();
  await expect(page.getByText('まだ回答がありません。')).toHaveCount(0);
  await expect(recommendations(page).nth(0)).toContainText('架空の大分類A');
  await expect(recommendations(page).nth(0)).toContainText('正答率 40%（回答済み 10問）');
  await expect(recommendations(page).nth(1)).toContainText('架空の大分類B');
  await expect(recommendations(page).nth(1)).toContainText('未回答 30問');

  // 科目ごと（開くと大分類ごと）と難易度ごと
  const gk01 = subjectRow(page, 'GK01');
  await expect(gk01).toContainText('40%');
  await expect(gk01).toContainText('回答済み 10 / 150問・すべての回答では 40%');
  const categories = page.getByRole('list', { name: 'GK01の大分類ごと' }).getByRole('listitem');
  await expect(categories.first()).toBeHidden();
  await gk01.getByText('GK01 人工知能の基礎・歴史・動向').click();
  await expect(categories).toHaveCount(5);
  await expect(categories.nth(0)).toContainText('架空の大分類A');
  await expect(categories.nth(0)).toContainText('40%');
  await expect(categories.nth(1)).toContainText('—');
  await expect(difficultyRows(page)).toHaveText([/^基礎100%/, /^標準20%/, /^応用0%/]);

  // ［解く］→ その分野（大分類A）をシャッフルで10問。演習の画面の「×」でホームへ（学習診断は履歴から置き換わる）
  await page.getByRole('button', { name: 'GK01・架空の大分類Aを解く' }).click();
  await expect(page).toHaveURL(/#\/quiz$/);
  await expect(heading(page)).toHaveText('1 / 10');
  await expect(page.getByText(/^GK01・架空の大分類A・/)).toBeVisible();
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(page.getByRole('link', { name: /続きから/ })).toContainText('基礎・歴史・架空の大分類A・シャッフル');

  // 途中の演習があれば確かめてから始める。未回答の提案は続きの未回答から順番どおり（大分類B の先頭は 0031）
  await page.getByRole('link', { name: /^学習診断/ }).click();
  await page.getByRole('button', { name: 'GK01・架空の大分類Bを解く' }).click();
  const dialog = page.getByRole('dialog', { name: '新しく始めますか？' });
  await expect(dialog).toContainText('途中の演習（1 / 10問目）は終わりにします。');
  await dialog.getByRole('button', { name: '始める' }).click();
  await expect(page).toHaveURL(/#\/quiz$/);
  await expect(heading(page)).toHaveText('1 / 10');
  await expect(page.getByText('GK01・架空の大分類B・基礎')).toBeVisible();
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(page.getByRole('link', { name: /続きから/ })).toContainText('基礎・歴史・架空の大分類B・未回答');
});

test('解き直しで正答率が上がっただけの分野も、初回の正答率から見つけて先に出す（PR 33）', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('GK01.pdf', 'fake:GK01')]);
  await page.getByRole('link', { name: /^GK01/ }).click();
  await page.getByRole('button', { name: '10問で始める' }).click();
  // 大分類A の10問を4問正解 → 間違えた6問を解き直して全部正解
  for (let i = 1; i <= 10; i++) {
    await expect(heading(page)).toHaveText(`${i} / 10`);
    await (i <= 4 ? correctChoice(page) : wrongChoice(page)).click();
    await page.getByRole('button', { name: i < 10 ? '次へ' : '結果を見る' }).click();
  }
  // 時計は止めてあるので進める（同じ時刻だと、どちらが初めての回答か決まらない）
  await page.clock.setFixedTime(new Date(NOW.getTime() + 10 * 60_000));
  await page.getByRole('button', { name: '間違えた6問をもう一度' }).click();
  for (let i = 1; i <= 6; i++) {
    await expect(heading(page)).toHaveText(`${i} / 6`);
    await correctChoice(page).click();
    await page.getByRole('button', { name: i < 6 ? '次へ' : '結果を見る' }).click();
  }
  await page.getByRole('link', { name: 'ホームへ' }).click();

  // 今の正答率は 100% でも一番上。未回答の多い分野（30問）はその次
  await page.getByRole('link', { name: /^学習診断/ }).click();
  await expect(recommendations(page).nth(0)).toContainText('架空の大分類A');
  await expect(recommendations(page).nth(0)).toContainText('初回の正答率 40%（今は 100%）未回答 20問');
  await expect(recommendations(page).nth(1)).toContainText('未回答 30問');
  await page.getByRole('button', { name: 'GK01・架空の大分類Aを解く' }).click();
  await expect(heading(page)).toHaveText('1 / 10');
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(page.getByRole('link', { name: /続きから/ })).toContainText('基礎・歴史・架空の大分類A・未回答');
});

test('教材が無ければ取り込みの案内', async ({ page }) => {
  await page.goto('./#/stats');
  await expect(page.getByRole('heading', { name: '教材がまだありません' })).toBeVisible();
  await page.getByRole('link', { name: '教材を取り込む' }).click();
  await expect(page).toHaveURL(/#\/import$/);
});
