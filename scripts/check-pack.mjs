// 追加問題ファイル・やさしい解説ファイルの検証（design.md 4.8・4.9）。Claude が作ったファイルを、利用者に渡す前に手元で確かめる。
//
//   npm run check:pack -- private/T1.gkq.json private/E1.gke.json [ほかのファイル…]
//
// 中の format で種類を分け、アプリの取り込み（S6）と同じ検証（src/domain/question/questionPack.ts・easyExplanationFile.ts）と、
// 同じ文言（src/ui/format/packReport.ts・easyExplanationReport.ts）を使う。
// やさしい解説の、取り込み済みの問題との正答の記号の照らし合わせは端末の中でだけ行う。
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
  console.error('使い方: npm run check:pack -- <追加問題ファイル（.gkq.json）・やさしい解説ファイル（.gke.json）> [ほかのファイル…]');
  process.exit(2);
}

const { readQuestionPack, QUESTION_PACK_FILE_SUFFIX } = await load('src/domain/question/questionPack.ts');
const { packCountText, packIssueText, packProblemLines } = await load('src/ui/format/packReport.ts');
const { detectJsonFileKind, readEasyExplanationFile, EASY_EXPLANATION_FILE_SUFFIX } = await load('src/domain/question/easyExplanationFile.ts');
const { easyCountText, easyIssueText, easyProblemLines } = await load('src/ui/format/easyExplanationReport.ts');

/** やさしい解説ファイルの結果の見出しと行 @param {string} file @param {string} text */
function checkExplanations(file, text) {
  const report = readEasyExplanationFile(text, new Date());
  const lines = [...report.issues.map(easyIssueText), ...easyProblemLines(report)];
  if (!file.toLowerCase().endsWith(EASY_EXPLANATION_FILE_SUFFIX)) lines.push(`ファイルの名前が ${EASY_EXPLANATION_FILE_SUFFIX} で終わっていません`);
  return { head: `やさしい解説・${easyCountText(report)}`, lines, canSave: report.canSave(), passed: '全件合格' };
}

/** 追加問題ファイルの結果の見出しと行 @param {string} file @param {string} text */
function checkQuestions(file, text) {
  const report = readQuestionPack(text);
  const lines = [...report.issues.map(packIssueText), ...packProblemLines(report)];
  if (!file.toLowerCase().endsWith(QUESTION_PACK_FILE_SUFFIX)) lines.push(`ファイルの名前が ${QUESTION_PACK_FILE_SUFFIX} で終わっていません`);
  return { head: `${report.code ?? '記号が読めません'}・${packCountText(report)}`, lines, canSave: report.canSave(), passed: '全問合格' };
}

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
  const { head, lines, canSave, passed } = detectJsonFileKind(text) === 'explanations' ? checkExplanations(file, text) : checkQuestions(file, text);
  if (lines.length === 0) {
    console.log(`✓ ${file}: ${head}（${passed}）`);
    continue;
  }
  failed = true;
  console.log(`✗ ${file}: ${head}${canSave ? '' : '（保存できません）'}`);
  for (const line of lines) console.log(`  ${line}`);
}
process.exit(failed ? 1 : 0);
