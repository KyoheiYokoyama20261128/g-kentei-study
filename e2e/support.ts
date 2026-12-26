import { expect, type Page } from '@playwright/test';

/**
 * 通しのテストの共通の準備（design.md 7.1）。
 * - 時刻: 2026-12-10(木) 20:00（日本時間）に固定する
 * - 通信: 開発サーバー（localhost）以外への通信はすべて止める（テストで外部のサービスに接続しない。CLAUDE.md）
 * - 教材: 開発サーバーは VITE_FAKE_PDF=1 で動くので、どのファイルを選んでも架空の教材として読む（src/dev/FakePdfReader.ts）
 */
export const NOW = new Date('2026-12-10T20:00:00+09:00');

export async function setUp(page: Page): Promise<void> {
  await page.clock.setFixedTime(NOW);
  await page.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort(),
  );
}

/**
 * 取り込みの画面で選ぶファイル。中身は FakePdfReader が読む架空の教材の指定（実物の PDF は使わない）:
 * 'fake:GK01'（その科目の全問合格の冊）・'fake:GK02:problems'（0041・0107 が不合格）・'fake:empty'・'fake:broken'、
 * それ以外は見出しに科目の無い冊（科目はファイル名から探す）
 */
export function fakePdf(name: string, spec: string) {
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(spec, 'utf8') };
}

/** 取り込みの画面で架空の教材を選ぶ */
export async function choosePdfs(page: Page, files: ReturnType<typeof fakePdf>[]): Promise<void> {
  await page.getByLabel('PDF を選ぶ', { exact: true }).setInputFiles(files);
}

/**
 * 架空の追加問題ファイル（design.md 4.8）。中身はテストの中で作る（src/testing/fictionalPack.ts。`*.gkq.json` はリポジトリに置かない）
 */
export function packFile(name: string, text: string) {
  return { name, mimeType: 'application/json', buffer: Buffer.from(text, 'utf8') };
}

/** 取り込みの画面で追加問題ファイルを選ぶ */
export async function choosePacks(page: Page, files: ReturnType<typeof packFile>[]): Promise<void> {
  await page.getByLabel('追加問題・やさしい解説のファイルを選ぶ', { exact: true }).setInputFiles(files);
}

/** 取り込みの解析・保存を待つ時間（架空の教材を複数冊まとめて読むとき） */
const IMPORT_TIMEOUT_MS = 20_000;

/**
 * 保存した後にホームへ移り、保存した数の知らせが出るまで待つ。
 * ホームは保存した数を履歴の state から消すために一度だけ自分に移動し直す。その前に次の画面へ移ると戻されるので、終わるまで待つ
 */
export async function expectSaved(page: Page, notice: string | RegExp, timeout?: number): Promise<void> {
  await expect(page.getByText(notice)).toBeVisible({ timeout });
  await page.waitForFunction(() => (window.history.state as { usr?: { imported?: unknown } } | null)?.usr?.imported === undefined);
}

/** ホームから架空の教材を取り込んで保存する（ほかの通しのテストの準備） */
export async function importFictionalBooks(page: Page, files: ReturnType<typeof fakePdf>[]): Promise<void> {
  await page.goto('./#/import');
  await choosePdfs(page, files);
  const save = page.getByRole('button', { name: /^保存する（/ });
  // 6冊（900問）の解析は CI の混み具合で5秒（既定）を超えることがあるので長めに待つ
  await expect(save).toBeEnabled({ timeout: IMPORT_TIMEOUT_MS });
  await save.click();
  await expectSaved(page, /を保存しました$/, IMPORT_TIMEOUT_MS);
}

/** 取り込みの画面の冊ごとの結果（見出しで探す） */
export function bookCard(page: Page, heading: string | RegExp) {
  return page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: heading }) });
}
