import { expect, test } from '@playwright/test';
import { fictionalEasyFileText } from '../src/testing/fictionalEasyExplanations';
import { fictionalPackText } from '../src/testing/fictionalPack';
import { bookCard, choosePacks, packFile, setUp } from './support';

/**
 * やさしい解説（design.md 4.9・7.1）。架空の追加問題と架空のやさしい解説ファイルを取り込み、解説の一番上に出ることを確かめる。
 * ファイルの中身はテストの中で作る（src/testing/fictionalEasyExplanations.ts。`*.gke.json` はリポジトリに置かない）
 */

test.beforeEach(async ({ page }) => {
  await setUp(page);
});

test('やさしい解説ファイルを取り込むと解説の一番上に出る。正答の記号が違うものは断る。設定で消せる', async ({ page }) => {
  // 架空の追加問題 T1-0001〜0004（正答は b・d・a・c）を先に取り込む
  await page.goto('./#/import');
  await choosePacks(page, [packFile('T1.gkq.json', fictionalPackText({ count: 4 }))]);
  await page.getByRole('button', { name: '保存する（追加1件・4問）' }).click();
  await expect(page.getByText('追加1件・4問を保存しました')).toBeVisible();

  // T1-0002 は正答の記号が違う（d ではなく a）ので不合格。まだ無い問題（GK03-0001）は保存できる
  await page.goto('./#/import');
  const text = fictionalEasyFileText([
    { questionId: 'T1-0001', correctKey: 'b' },
    { questionId: 'T1-0002', correctKey: 'a' },
    { questionId: 'GK03-0001', correctKey: 'c' },
  ]);
  await choosePacks(page, [packFile('E1.gke.json', text)]);
  const card = bookCard(page, '架空のやさしい解説');
  await expect(card).toContainText('やさしい解説ファイル・E1.gke.json');
  await expect(card).toContainText('3件中2件');
  await expect(card.getByRole('listitem')).toHaveText(['T1-0002 取り込み済みの問題と正答の記号（correctKey）が違います']);
  await page.getByRole('button', { name: '保存する（やさしい解説2問ぶん）' }).click();
  await expect(page.getByText('やさしい解説2問ぶんを保存しました')).toBeVisible();

  // 問題の詳細: 解説の一番上にやさしい解説（本文・ひとことポイント・用語）
  await page.goto('./#/questions/T1-0001');
  const explanations = page.getByRole('region', { name: '解説' });
  const first = explanations.locator('.explanation').first();
  await expect(first.getByRole('heading', { name: 'やさしい解説' })).toBeVisible();
  await expect(first).toContainText('架空のやさしい解説（T1-0001）');
  await expect(first).toContainText('ひとことポイント架空のひとことポイント（T1-0001）');
  await expect(first.getByRole('definition')).toHaveText('架空の用語の短い説明。');

  // 正答の記号が違うものは保存していないので出ない
  await page.goto('./#/questions/T1-0002');
  await expect(page.getByRole('region', { name: '解説' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'やさしい解説' })).toHaveCount(0);

  // 設定: 数と削除
  await page.goto('./#/settings');
  await expect(page.getByText('やさしい解説 2問ぶん')).toBeVisible();
  await page.getByRole('button', { name: 'やさしい解説をすべて削除' }).click();
  const dialog = page.getByRole('dialog', { name: 'やさしい解説をすべて削除しますか？' });
  await dialog.getByRole('button', { name: '削除する' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('取り込んだやさしい解説はありません')).toBeVisible();

  await page.goto('./#/questions/T1-0001');
  await expect(page.getByRole('region', { name: '解説' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'やさしい解説' })).toHaveCount(0);
});
