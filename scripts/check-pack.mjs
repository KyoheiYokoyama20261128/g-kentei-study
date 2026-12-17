// 追加問題ファイルの検証（design.md 4.8）。Claude が作ったファイルを、利用者に渡す前に手元で確かめる。
//
//   npm run check:pack -- private/T1.gkq.json [ほかのファイル…]
//
// アプリの取り込み（S6）と同じ検証（src/domain/question/questionPack.ts）と、同じ文言（src/ui/format/packReport.ts）を使う。
// 出すのは記号・問題の数・問題の ID（無ければ何問目か）・項目の名前と理由だけ。問題の文・ファイルの名前（title）は出さない
// （教材の文をログに残さないため。CLAUDE.md）。
// 取り込み済みのファイルとの記号の重なりは端末の中にしか無いので、ここでは確かめない（設定の画面の「次に作るファイルの記号」を使う）。
// 全部のファイルが全問合格なら終了コード 0、問題点が1つでもあれば 1。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));

/** TypeScript のモジュールを読む（Vite で変換する。設定ファイルは読まない） @param {string} path */
async function load(path) {
  const { module } = await runnerImport(fileURLToPath(new URL(`../${path}`, import.meta.url)), { root, configFile: false, logLevel: 'silent' });
  return module;
}

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('使い方: npm run check:pack -- <追加問題ファイル（.gkq.json）> [ほかのファイル…]');
  process.exit(2);
}

const { readQuestionPack, QUESTION_PACK_FILE_SUFFIX } = await load('src/domain/question/questionPack.ts');
const { packCountText, packIssueText, packProblemLines } = await load('src/ui/format/packReport.ts');

let failed = false;
for (const file of files) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    console.log(`✗ ${file}: 読めませんでした`);
    failed = true;
    continue;
  }
  const report = readQuestionPack(text);
  const lines = [...report.issues.map(packIssueText), ...packProblemLines(report)];
  if (!file.toLowerCase().endsWith(QUESTION_PACK_FILE_SUFFIX)) lines.push(`ファイルの名前が ${QUESTION_PACK_FILE_SUFFIX} で終わっていません`);
  const head = `${report.code ?? '記号が読めません'}・${packCountText(report)}`;
  if (lines.length === 0) {
    console.log(`✓ ${file}: ${head}（全問合格）`);
    continue;
  }
  failed = true;
  console.log(`✗ ${file}: ${head}${report.canSave() ? '' : '（保存できません）'}`);
  for (const line of lines) console.log(`  ${line}`);
}
process.exit(failed ? 1 : 0);
