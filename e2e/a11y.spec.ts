import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { fictionalEasyFileText } from '../src/testing/fictionalEasyExplanations';
import { fictionalPackText } from '../src/testing/fictionalPack';
import { choosePacks, choosePdfs, expectSaved, fakePdf, importFictionalBooks, packFile, setUp } from './support';

/**
 * アクセシビリティの確認（design.md 5.4・7.1）。主な画面とダイアログを axe で調べ、ライト・ダークの両方で違反が無いことを確かめる。
 * 調べるのは WCAG 2.2 の A・AA と axe のおすすめ（best-practice）。架空の教材だけを使う。
 * 失敗の表示は規則の名前と場所（セレクター）だけ
 */

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

test.beforeEach(async ({ page }) => {
  await setUp(page);
  // 色の切り替えの途中を調べないよう、動きを止める
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

/** いまの画面をライト・ダークで調べる */
async function expectAccessible(page: Page, where: string): Promise<void> {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    // 動きを止めても色の変化は 0.01ms 残る（base.css）。混んでいると途中の色を測るので、次の描画で始まった変化が終わるまで待つ
    await page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
    });
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    // 色の濃さは数値（前景・背景の色と比）も出す。どちらも画面の文字は含まない
    const found = violations.map(
      (v) =>
        `${v.id}（${v.impact ?? '-'}）: ${v.nodes
          .map((n) => `${n.target.join(' ')}${v.id === 'color-contrast' ? ` [${n.any.map((a) => a.message).join(' ')}]` : ''}`)
          .join(' / ')}`,
    );
    expect(found, `${where}・${colorScheme === 'light' ? 'ライト' : 'ダーク'}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
}

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const choices = (page: Page) => page.getByRole('list', { name: '選択肢' }).getByRole('button');
const correctChoice = (page: Page) => choices(page).filter({ hasText: '一度だけ出す' });
const wrongChoice = (page: Page) => choices(page).filter({ hasText: '何度も出し直す' }).first();

test('ホーム・取り込み', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('link', { name: '教材を取り込む' })).toBeVisible();
  await expectAccessible(page, 'ホーム（教材なし）');

  await page.getByRole('link', { name: '教材を取り込む' }).click();
  await choosePdfs(page, [fakePdf('first.pdf', 'fake:GK01'), fakePdf('second.pdf', 'fake:GK02:problems'), fakePdf('book.pdf', '')]);
  await expect(page.getByText('科目が分かりませんでした')).toBeVisible();
  await expect(page.getByRole('button', { name: /^保存する（/ })).toBeEnabled();
  await expectAccessible(page, '取り込み（結果）');

  await page.getByRole('button', { name: /^保存する（/ }).click();
  await expectSaved(page, /を保存しました$/);
  await expectAccessible(page, 'ホーム（教材あり）');
});

test('ホーム（今日のメニュー・バックアップの知らせ。PR 18）', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await page.goto('./#/settings');
  await page.getByRole('textbox', { name: '試験日' }).fill('2027-01-31');
  await page.goto('./#/');
  await page.getByRole('button', { name: '始める' }).click();
  await wrongChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/不正解/);
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  // 7日後: 復習の日が来た問題・新しい問題のメニューと、バックアップの知らせが出る
  await page.clock.setFixedTime(new Date('2026-12-17T20:00:00+09:00'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('region', { name: '今日のメニュー' })).toContainText('復習 1問');
  await expect(page.getByRole('link', { name: /バックアップを書き出していません/ })).toBeVisible();
  await expectAccessible(page, 'ホーム（今日のメニュー・バックアップの知らせ）');
});

test('5分だけ解く（PR 31）', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await page.getByRole('button', { name: '5分だけ解く' }).click();
  await expect(heading(page)).toHaveText('1問目・あと約5分');
  await expectAccessible(page, '5分だけ解く');
  for (const minute of [2, 4, 6]) {
    await page.clock.setFixedTime(new Date(Date.UTC(2026, 11, 10, 11, minute)));
    await page.getByRole('button', { name: 'とばす' }).click();
  }
  await expect(page.getByText('5分たちました。おつかれさまでした')).toBeVisible();
  await expectAccessible(page, '5分だけ解くの結果');
});

test('学習カレンダー（PR 19）', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await page.getByRole('button', { name: '始める' }).click();
  await correctChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/正解/);
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();
  await page.getByRole('link', { name: /^学習カレンダー/ }).click();
  await expect(page.getByRole('heading', { name: '1日連続・今日 1問' })).toBeVisible();
  await expectAccessible(page, '学習カレンダー');
});

test('演習の「自信なし」（PR 20）', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await page.getByRole('button', { name: '始める' }).click();
  const unsure = page.getByRole('region', { name: '操作' }).getByRole('button', { name: '自信なし' });
  await unsure.click();
  await expect(unsure).toHaveAttribute('aria-pressed', 'true');
  await expectAccessible(page, '演習（自信なしを押した）');
  await correctChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/正解/);
  await expect(unsure).toHaveAttribute('aria-pressed', 'true');
  await expectAccessible(page, '演習（自信なしで答えた）');
});

test('演習・結果・問題の詳細', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await page.getByRole('button', { name: '始める' }).click();
  await expect(heading(page)).toHaveText('1 / 10');
  await expectAccessible(page, '演習（答える前）');

  await wrongChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/不正解/);
  await expectAccessible(page, '演習（不正解）');
  await page.getByRole('button', { name: '次へ' }).click();
  await correctChoice(page).click();
  await expect(page.getByRole('status')).toHaveText(/正解/);
  await page.getByRole('button', { name: 'ブックマーク' }).click();
  await expectAccessible(page, '演習（正解・ブックマーク）');

  // 残りはとばして結果へ
  await page.getByRole('button', { name: '次へ' }).click();
  for (let i = 3; i <= 10; i++) {
    await expect(heading(page)).toHaveText(`${i} / 10`);
    await page.getByRole('button', { name: 'とばす' }).click();
  }
  await expect(page.getByText(/^10問中 1問 正解/)).toBeVisible();
  await expectAccessible(page, '結果');

  await page.getByRole('list').getByRole('link', { name: /GK01-0001/ }).click();
  await expect(heading(page)).toHaveText('GK01-0001');
  await expectAccessible(page, '問題の詳細');
});

test('出題条件・確認ダイアログ・復習・学習診断・設定', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01'), fakePdf('second.pdf', 'fake:GK02')]);
  await page.getByRole('button', { name: '始める' }).click();
  await wrongChoice(page).click();
  await page.getByRole('button', { name: '次へ' }).click();
  await correctChoice(page).click();
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();

  await page.goto('./#/quiz/new');
  await expect(page.getByText(/^該当 \d+問/)).toBeVisible();
  await expectAccessible(page, '出題条件');
  await page.getByRole('button', { name: /問で始める$/ }).click();
  await expect(page.getByRole('dialog', { name: '新しく始めますか？' })).toBeVisible();
  await expectAccessible(page, '確認ダイアログ');
  await page.getByRole('dialog').getByRole('button', { name: 'キャンセル' }).click();

  for (const tab of ['due', 'mistakes', 'bookmarks']) {
    await page.goto(`./#/notebook?tab=${tab}`);
    await expect(heading(page)).toHaveText('復習');
    await expectAccessible(page, `復習（${tab}）`);
  }

  await page.goto('./#/stats');
  await expect(page.getByRole('region', { name: '次にやるべき分野' })).toBeVisible();
  await page.locator('summary').first().click();
  await expectAccessible(page, '学習診断');

  await page.goto('./#/settings');
  await expect(heading(page)).toHaveText('設定');
  await expectAccessible(page, '設定');
});

test('模試（準備・解く・問題の一覧・結果）', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await page.goto('./#/exam');
  await expect(page.getByRole('radio', { name: /29問/ })).toBeChecked();
  await expectAccessible(page, '模試の準備');

  await page.getByRole('button', { name: '29問・20分で始める' }).click();
  await expect(heading(page)).toHaveText('1 / 29');
  await correctChoice(page).click();
  await page.getByRole('button', { name: '見直す' }).click();
  await expectAccessible(page, '模試');

  await page.getByRole('button', { name: '問題一覧' }).click();
  await expect(page.getByRole('list', { name: '問題の番号' })).toBeVisible();
  await expectAccessible(page, '模試の問題の一覧');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: '終了して採点' }).click();
  const dialog = page.getByRole('dialog', { name: '終了して採点しますか？' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '採点する' }).click();
  await expect(page.getByText(/^29問中 1問 正解/)).toBeVisible();
  await page.locator('.exam-review__item summary').first().click();
  await expectAccessible(page, '模試の結果');

  // 2回目を終えると、準備の画面に得点の推移（グラフ・科目ごと。PR 23）
  await page.getByRole('button', { name: '模試' }).click();
  await page.getByRole('button', { name: '29問・20分で始める' }).click();
  await expect(heading(page)).toHaveText('1 / 29');
  await page.getByRole('button', { name: '終了して採点' }).click();
  await page.getByRole('dialog', { name: '終了して採点しますか？' }).getByRole('button', { name: '採点する' }).click();
  await expect(page.getByText(/^29問中 0問 正解/)).toBeVisible();
  await page.getByRole('button', { name: '模試' }).click();
  await expect(page.getByRole('region', { name: '得点の推移' }).getByRole('img')).toBeVisible();
  await expectAccessible(page, '模試の準備（得点の推移）');
});

test('追加問題（取り込み・出題条件・演習・設定）', async ({ page }) => {
  await page.goto('./#/import');
  await choosePdfs(page, [fakePdf('first.pdf', 'fake:GK01')]);
  // 合格・読めない・記号の重なり（同じ記号 T1 の別のファイル）
  await choosePacks(page, [
    packFile('T1.gkq.json', fictionalPackText({ count: 6 })),
    packFile('broken.gkq.json', '{'),
    packFile('other.gkq.json', fictionalPackText({ packId: '0f6b2d1e-8c3a-4e5f-a7b9-1d2c3e4f5a6b', title: '別の架空の教科書' })),
  ]);
  await expect(page.getByText(/^同じ記号（T1）か同じファイルが2つあります/)).toHaveCount(2);
  await expect(page.getByText('JSON として読めませんでした')).toBeVisible();
  await expectAccessible(page, '取り込み（追加問題ファイル）');

  await page.getByRole('button', { name: 'other.gkq.json を外す' }).click();
  await page.getByRole('button', { name: '保存する（1冊・追加1件・156問）' }).click();
  await expectSaved(page, /を保存しました$/);

  await page.goto('./#/quiz/new');
  await page.getByRole('group', { name: '出どころ' }).getByRole('radio', { name: '追加だけ' }).check();
  await expect(page.getByText('該当 6問（すべて出します）')).toBeVisible();
  await expectAccessible(page, '出題条件（出どころ）');

  await page.getByRole('button', { name: '6問で始める' }).click();
  await expect(page.locator('.quiz__added')).toBeVisible();
  await expectAccessible(page, '演習（追加した問題）');
  await correctChoice(page).click();
  await expect(page.getByText(/^もとにした箇所: /)).toBeVisible();
  await expectAccessible(page, '演習（追加した問題・解説）');
  await page.getByRole('button', { name: '演習を中断してホームへ' }).click();

  await page.goto('./#/settings');
  await expect(page.getByText('次に作るファイルの記号: T2')).toBeVisible();
  await expectAccessible(page, '設定（追加問題）');
  await page.getByRole('button', { name: 'T1 を削除' }).click();
  await expect(page.getByRole('dialog', { name: 'T1 の追加問題を削除しますか？' })).toBeVisible();
  await expectAccessible(page, '追加問題の削除の確認');
});

test('やさしい解説（取り込み・問題の詳細・設定。PR 27）', async ({ page }) => {
  await page.goto('./#/import');
  await choosePacks(page, [
    packFile('T1.gkq.json', fictionalPackText({ count: 2 })),
    packFile('E1.gke.json', fictionalEasyFileText([{ questionId: 'T1-0001', correctKey: 'b' }, { questionId: 'T1-0002', correctKey: 'd' }])),
    packFile('broken.gke.json', fictionalEasyFileText([{ questionId: 'x', correctKey: 'a' }])),
  ]);
  await expect(page.getByText('1件目 問題 ID（questionId）の形が正しくありません')).toBeVisible();
  await expectAccessible(page, '取り込み（やさしい解説ファイル）');
  await page.getByRole('button', { name: 'broken.gke.json を外す' }).click();
  await page.getByRole('button', { name: '保存する（追加1件・2問・やさしい解説2問ぶん）' }).click();
  await expectSaved(page, /を保存しました$/);

  await page.goto('./#/questions/T1-0001');
  await expect(page.getByRole('heading', { name: 'やさしい解説' })).toBeVisible();
  await expectAccessible(page, '問題の詳細（やさしい解説）');

  await page.goto('./#/settings');
  await expect(page.getByText('やさしい解説 2問ぶん')).toBeVisible();
  await page.getByRole('button', { name: 'やさしい解説をすべて削除' }).click();
  await expect(page.getByRole('dialog', { name: 'やさしい解説をすべて削除しますか？' })).toBeVisible();
  await expectAccessible(page, 'やさしい解説の削除の確認');
});

test('用語カード（PR 34）', async ({ page }) => {
  await page.goto('./#/terms');
  await expect(page.getByRole('heading', { name: '用語がまだありません' })).toBeVisible();
  await expectAccessible(page, '用語カード（用語なし）');
  await page.goto('./#/import');
  await choosePacks(page, [
    packFile('T1.gkq.json', fictionalPackText({ count: 2 })),
    packFile('E1.gke.json', fictionalEasyFileText([{ questionId: 'T1-0001', correctKey: 'b' }])),
  ]);
  await page.getByRole('button', { name: /^保存する（/ }).click();
  await expectSaved(page, /を保存しました$/);
  await page.goto('./#/terms');
  await page.getByRole('button', { name: '始める' }).waitFor();
  await expectAccessible(page, '用語カード（範囲）');
  await page.getByRole('button', { name: '始める' }).click();
  await page.getByRole('button', { name: '意味を見る' }).click();
  await expect(page.getByRole('group', { name: '意味' })).toBeVisible();
  await expectAccessible(page, '用語カード（意味）');
  await page.getByRole('button', { name: '覚えた' }).click();
  await expect(page.getByRole('heading', { name: '1語を見返しました' })).toBeVisible();
  await expectAccessible(page, '用語カード（終わり）');
});

test('問題の検索（PR 24）', async ({ page }) => {
  await importFictionalBooks(page, [fakePdf('first.pdf', 'fake:GK01')]);
  await page.goto('./#/search');
  await expect(page.getByRole('searchbox', { name: '探す語' })).toBeFocused();
  await expectAccessible(page, '問題の検索（語なし）');
  await page.getByRole('searchbox', { name: '探す語' }).fill('みかん法12');
  await expect(page.getByRole('list', { name: '検索の結果' }).getByRole('listitem')).toHaveCount(11);
  await expectAccessible(page, '問題の検索（結果）');
});

test('見つからない画面', async ({ page }) => {
  await page.goto('./#/no-such-page');
  await expect(heading(page)).toBeVisible();
  await expectAccessible(page, '見つからない画面');
});

test('資格の切り替え・情報セキュリティマネジメント試験の画面（PR 35）', async ({ page }) => {
  await page.goto('./#/');
  await page.getByRole('button', { name: '資格', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '資格を切り替える' })).toBeVisible();
  await expectAccessible(page, '資格の切り替え');
  await page.getByRole('dialog').getByRole('button', { name: '情報セキュリティマネジメント試験' }).click();
  await expect(page.getByRole('heading', { name: '問題がまだありません' })).toBeVisible();
  await expectAccessible(page, 'ホーム（情報セキュリティマネジメント試験・問題なし）');
  await page.getByRole('link', { name: '問題を取り込む' }).click();
  await choosePacks(page, [packFile('S1.gkq.json', fictionalPackText({ code: 'S1' }))]);
  await expect(page.getByRole('button', { name: /^保存する（/ })).toBeEnabled();
  await expectAccessible(page, '問題の取り込み');
  await page.getByRole('button', { name: /^保存する（/ }).click();
  await expectSaved(page, /を保存しました$/);
  await expectAccessible(page, 'ホーム（情報セキュリティマネジメント試験）');
});
