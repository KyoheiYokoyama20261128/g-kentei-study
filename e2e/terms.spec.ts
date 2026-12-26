import { expect, test, type Page } from '@playwright/test';
import { fictionalEasyFileText } from '../src/testing/fictionalEasyExplanations';
import { fictionalQuestionModel } from '../src/testing/fictionalTextbook';
import { choosePacks, expectSaved, fakePdf, importFictionalBooks, packFile, setUp } from './support';

/** 用語カード（PR 34。design.md 7.1）の通しのテスト。架空の教材と架空のやさしい解説だけを使う */

const bar = (page: Page) => page.getByRole('region', { name: '操作' });
const press = (page: Page, name: string) => bar(page).getByRole('button', { name }).click();

test('やさしい解説の用語をめくって見返す。「まだ」はこの回の最後にもう一度出る', async ({ page }) => {
  await setUp(page);
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  // やさしい解説が無いうちは、ホームにカードを出さず、開くと案内
  await expect(page.getByRole('link', { name: /^学習診断/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /^用語カード/ })).toHaveCount(0);
  await page.goto('./#/terms');
  await expect(page.getByRole('heading', { name: '用語がまだありません' })).toBeVisible();

  // GK01 の2問ぶん（用語2つ）と、取り込んでいない科目の1問ぶん（数えない）
  await page.getByRole('link', { name: 'ファイルを取り込む' }).click();
  const items = [1, 2].map((n) => fictionalQuestionModel('GK01', n)).map((q) => ({ questionId: q.id, correctKey: q.correctKey }));
  await choosePacks(page, [packFile('E1.gke.json', fictionalEasyFileText([...items, { questionId: 'GK03-0001', correctKey: 'c' }]))]);
  await page.getByRole('button', { name: /^保存する（/ }).click();
  await expectSaved(page, /を保存しました$/);

  await page.getByRole('link', { name: /^用語カード/ }).click();
  await expect(page.getByRole('combobox', { name: '見返す用語' }).getByRole('option')).toHaveText(['すべて（2語）', 'GK01 基礎・歴史（2語）']);
  await press(page, '始める');

  // 1枚目: 用語だけ → 意味を見る → まだ
  const term = page.getByRole('heading', { level: 2 });
  await expect(page.getByText('覚えた 0 / 2語')).toBeVisible();
  await expect(term).toBeFocused();
  const first = (await term.textContent()) ?? '';
  expect(first).toMatch(/^架空の用語GK01-000[12]$/);
  const meaning = page.getByRole('group', { name: '意味' });
  await expect(meaning).toHaveCount(0);
  await press(page, '意味を見る');
  await expect(meaning).toBeFocused();
  await expect(meaning).toContainText('架空の用語の短い説明。');
  await expect(meaning).toContainText(`${first.slice(-9)} の解説より`);
  await press(page, 'まだ');

  // 2枚目を覚えたら、1枚目がもう一度出る
  await expect(term).not.toHaveText(first);
  await expect(meaning).toHaveCount(0);
  await press(page, '意味を見る');
  await press(page, '覚えた');
  await expect(page.getByText('覚えた 1 / 2語')).toBeVisible();
  await expect(term).toHaveText(first);
  await press(page, '意味を見る');
  await press(page, '覚えた');

  await expect(page.getByRole('heading', { name: '2語を見返しました' })).toBeFocused();
  await expect(page.getByText('この範囲の用語をすべて見返しました。')).toBeVisible();
  await press(page, '範囲を選ぶ');
  await expect(bar(page).getByRole('button', { name: '始める' })).toBeVisible();
});
