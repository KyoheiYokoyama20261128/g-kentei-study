import { expect, test, type Page } from '@playwright/test';
import { fakePdf, importFictionalBooks, setUp } from './support';

/**
 * 出題条件（S2）・ホームの科目の一覧（S1）・設定（S7）の通しのテスト（design.md 7.1）。架空の教材だけを使う。
 * 架空の教材は1冊150問で、難易度は基礎45・標準75・応用30問（src/testing/fictionalTextbook.ts）
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
});

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const matching = (page: Page) => page.locator('.setup-matching');
const subjectCards = (page: Page) => page.getByRole('heading', { name: '科目' }).locator('xpath=..').getByRole('listitem');
const correctChoice = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button').filter({ hasText: '一度だけ出す' });

test('科目のカードから出題条件を開き、難易度と問題数を選んで始める。答えるとホームの進み具合と正答率が変わる', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('a.pdf', 'fake:GK01'), fakePdf('b.pdf', 'fake:GK02')]);
  await expect(subjectCards(page).nth(1)).toContainText('0 / 150問');
  await expect(subjectCards(page).nth(1)).toContainText('正答率 —');
  await expect(subjectCards(page).nth(2)).toContainText('未取り込み');

  // 科目のカード → その科目を選んだ出題条件
  await page.getByRole('link', { name: /^GK02 / }).click();
  await expect(page).toHaveURL(/#\/quiz\/new\?subject=GK02$/);
  await expect(heading(page)).toHaveText('問題を解く');
  await expect(page.getByRole('button', { name: '機械学習（GK02 機械学習・数理統計）' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '全科目' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: /^DL基礎（GK03 .*・未取り込み）$/ })).toBeDisabled();
  await expect(matching(page)).toHaveText('該当 150問（このうち 10問を出します）');

  // 条件を変えるたびに数え直す
  await page.getByRole('button', { name: '基礎', exact: true }).click();
  await expect(page.getByRole('button', { name: '基礎', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(matching(page)).toHaveText('該当 45問（このうち 10問を出します）');
  await page.getByRole('button', { name: '全科目' }).click();
  await expect(matching(page)).toHaveText('該当 90問（このうち 10問を出します）');
  await page.getByRole('button', { name: '機械学習（GK02 機械学習・数理統計）' }).click();
  await page.getByRole('radio', { name: '20問' }).check();
  await expect(matching(page)).toHaveText('該当 45問（このうち 20問を出します）');

  await page.getByRole('button', { name: '20問で始める' }).click();
  await expect(page).toHaveURL(/#\/quiz$/);
  await expect(heading(page)).toHaveText('1 / 20');
  await expect(page.getByText(/^GK02・.*・基礎$/)).toBeVisible();
  await correctChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/正解/);

  // ×で閉じると、出題条件ではなくホームに戻る
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole('link', { name: /続きから/ })).toContainText('機械学習・基礎');
  await expect(subjectCards(page).nth(1)).toContainText('1 / 150問');
  await expect(subjectCards(page).nth(1)).toContainText('正答率 100%');
  await expect(subjectCards(page).nth(0)).toContainText('0 / 150問');
});

test('出題条件は前回選んだものを覚えておき、途中の演習があれば終わりにしてよいか確かめてから始める', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('a.pdf', 'fake:GK01')]);

  // 下部の［問題を解く］から開く。初めては全科目・すべて・順番どおり・10問
  await page.getByRole('link', { name: '問題を解く' }).click();
  await expect(heading(page)).toHaveText('問題を解く');
  await expect(page.getByRole('button', { name: '全科目' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('radio', { name: 'すべて', exact: true }).first()).toBeChecked();
  await expect(page.getByRole('radio', { name: '順番どおり' })).toBeChecked();
  await expect(page.getByRole('radio', { name: '10問' })).toBeChecked();

  await page.getByRole('radio', { name: '未回答だけ' }).check();
  await page.getByRole('radio', { name: 'シャッフル' }).check();
  await page.getByRole('group', { name: '問題数' }).getByRole('radio', { name: 'すべて' }).check();
  await expect(matching(page)).toHaveText('該当 150問（すべて出します）');
  await page.getByRole('button', { name: '150問で始める' }).click();
  await expect(heading(page)).toHaveText('1 / 150');
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await expect(page.getByRole('link', { name: /続きから/ })).toContainText('全科目・未回答・シャッフル');

  // 次に開くと前回の条件（再読み込みしても。設定の lastCriteria）
  await page.getByRole('link', { name: '問題を解く' }).click();
  await page.reload();
  await expect(page.getByRole('radio', { name: '未回答だけ' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'シャッフル' })).toBeChecked();
  await expect(page.getByRole('group', { name: '問題数' }).getByRole('radio', { name: 'すべて' })).toBeChecked();

  // 途中の演習があれば確かめる。キャンセルなら始めない
  await page.getByRole('radio', { name: '30問' }).check();
  await page.getByRole('button', { name: '30問で始める' }).click();
  const dialog = page.getByRole('dialog', { name: '新しく始めますか？' });
  await expect(dialog).toContainText('途中の演習（1 / 150問目）は終わりにします。答えた記録は残ります。');
  await dialog.getByRole('button', { name: 'キャンセル' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/#\/quiz\/new$/);

  await page.getByRole('button', { name: '30問で始める' }).click();
  await dialog.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 30');
});

test('教材が無いときの出題条件は、取り込みの案内を出す', async ({ page }) => {
  await page.goto('./#/quiz/new');
  await expect(heading(page)).toHaveText('問題を解く');
  await expect(page.getByRole('heading', { name: '教材がまだありません' })).toBeVisible();
  await expect(page.getByRole('link', { name: '教材を取り込む' })).toBeVisible();
});

test('設定で選択肢のシャッフルを切ると教材の並びのまま出る。文字の大きさはすぐに変わり、再読み込みしても残る', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('a.pdf', 'fake:GK01')]);
  await page.getByRole('link', { name: '設定', exact: true }).click();

  const shuffle = page.getByRole('switch', { name: '選択肢をシャッフル' });
  await expect(shuffle).toBeChecked();
  await shuffle.uncheck();
  await expect(shuffle).not.toBeChecked();

  const html = page.locator('html');
  await page.getByRole('radio', { name: '大', exact: true }).check();
  await expect(html).toHaveAttribute('data-font-size', 'large');
  await page.reload();
  await expect(html).toHaveAttribute('data-font-size', 'large');
  await expect(page.getByRole('radio', { name: '大', exact: true })).toBeChecked();
  await expect(page.getByRole('switch', { name: '選択肢をシャッフル' })).not.toBeChecked();

  // シャッフルしない演習は、教材の記号のまま（「教材では…」を添えない）
  await page.getByRole('button', { name: 'ホーム' }).click();
  await page.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 10');
  const labels = page.getByRole('list', { name: '選択肢' }).locator('.choice__label');
  await expect(labels).toHaveText(['ア', 'イ', 'ウ', 'エ']);
  await expect(page.getByText(/^教材では/)).toHaveCount(0);

  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await page.getByRole('link', { name: '設定', exact: true }).click();
  await page.getByRole('radio', { name: '標準' }).check();
  await expect(html).toHaveAttribute('data-font-size', 'standard');
});
