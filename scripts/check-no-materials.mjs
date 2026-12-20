// 教材が混ざっていないかの確認（design.md 7.2・CLAUDE.md「最重要：教材の扱い」）。
//
//   npm run check:materials
//
// CI（ci.yml・deploy.yml）の最初の手順と、手元のコミットの前に動かす。1つでも見つかれば失敗する。
// 調べるのは、コミットされているファイルと、まだコミットしていないが .gitignore で除かれていないファイル
// （次の `git add` で入ってしまうもの）。
//
// 失敗したときは、ファイルの名前と理由だけを出す。中身は出さない（教材の文をログに残さないため）。
// このチェックは最後の網。まず .gitignore とコミット前の確認で入れないことが前提。弱める・外す変更はしない。
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * 教材名。このスクリプト自身が引っかからないよう、文字コードの並びで持つ。
 * 照らし合わせは NFKC で正規化し、空白を除いてから行う（半角カナ・間の空白でもすり抜けないように）
 */
const MATERIAL_NAME_CODES = [[0x8cc7, 0x683c, 0x30d6, 0x30fc, 0x30c8, 0x30ad, 0x30e3, 0x30f3, 0x30d7]];
export const MATERIAL_NAMES = MATERIAL_NAME_CODES.map((codes) => String.fromCodePoint(...codes));

/** 教材名を書いてよいファイル（教材の扱いのルールそのものを書いた文書） */
const NAME_ALLOWED_PATHS = new Set(['CLAUDE.md', 'docs/requirements.md']);

/** 教材の解説の印。抽出した JSON・テキストを捕まえる（テストの架空の問題は .ts なので対象外） */
export const ANSWER_MARKERS = ['【正】', '【誤】', '総合解説：', '正答：'];

/** データファイルとみなす拡張子 */
const DATA_EXTENSIONS = ['.json', '.jsonl', '.ndjson', '.csv', '.tsv', '.txt', '.yaml', '.yml', '.xml', '.html'];

/** データファイルの大きさの上限（抽出した JSON は約 1.9MB） */
export const MAX_DATA_FILE_BYTES = 200 * 1024;

/** 大きさを調べないデータファイル */
const SIZE_ALLOWED_PATHS = new Set(['package-lock.json']);

/**
 * @typedef {{ path: string, content: Uint8Array }} RepoFile
 * @typedef {{ path: string, reason: string }} Violation
 */

/** @param {string} text */
function normalizeForMatching(text) {
  return text.normalize('NFKC').replace(/\s+/gu, '');
}

const NORMALIZED_NAMES = MATERIAL_NAMES.map(normalizeForMatching);
const NORMALIZED_MARKERS = ANSWER_MARKERS.map(normalizeForMatching);

/** @param {string} path */
function isDataFile(path) {
  const lower = path.toLowerCase();
  return DATA_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** 先頭に NUL があるものは画像などのバイナリとみなし、文字の確認をしない @param {Uint8Array} content */
function isBinary(content) {
  return content.subarray(0, 8000).includes(0);
}

/** @param {Uint8Array} content */
function startsWithPdfHeader(content) {
  return content.length >= 5 && Buffer.from(content.subarray(0, 5)).toString('latin1') === '%PDF-';
}

/**
 * ファイルの一覧から、教材が混ざっている疑いのあるものを返す（純粋な関数。テストは架空の内容で行う）
 * @param {readonly RepoFile[]} files
 * @returns {Violation[]}
 */
export function findViolations(files) {
  /** @type {Violation[]} */
  const violations = [];
  for (const { path, content } of files) {
    const add = (/** @type {string} */ reason) => violations.push({ path, reason });
    const lower = path.toLowerCase();

    if (lower.endsWith('.pdf')) add('PDF のファイル');
    else if (startsWithPdfHeader(content)) add('中身が PDF のファイル（拡張子が違う）');
    if (path.startsWith('tests/fixtures/')) add('実物の教材の置き場所（tests/fixtures/）のファイル');
    if (lower.endsWith('.gkq.json')) add('追加問題ファイル（.gkq.json）');
    if (lower.endsWith('.gke.json')) add('やさしい解説ファイル（.gke.json）');
    if (path.startsWith('private/')) add('作った追加問題・やさしい解説の置き場所（private/）のファイル');

    const data = isDataFile(path);
    if (data && !SIZE_ALLOWED_PATHS.has(path) && content.length > MAX_DATA_FILE_BYTES) {
      add(`大きなデータファイル（${Math.ceil(content.length / 1024)}KB。上限 ${MAX_DATA_FILE_BYTES / 1024}KB）`);
    }

    if (isBinary(content)) continue;
    const text = normalizeForMatching(Buffer.from(content).toString('utf8'));
    if (!NAME_ALLOWED_PATHS.has(path) && NORMALIZED_NAMES.some((name) => text.includes(name))) add('教材名を含む');
    if (data && NORMALIZED_MARKERS.some((marker) => text.includes(marker))) add('教材の解説の印（【正】など）を含む');
  }
  return violations;
}

/** コミットされているファイルと、.gitignore で除かれていない新しいファイル（消したファイルは除く） */
function listRepoFiles() {
  const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' });
  const paths = [...new Set(out.split('\0').filter((p) => p !== ''))];
  /** @type {RepoFile[]} */
  const files = [];
  for (const path of paths) {
    let isFile;
    try {
      isFile = statSync(path).isFile();
    } catch {
      continue; // 作業ツリーで消したファイル
    }
    if (isFile) files.push({ path, content: readFileSync(path) });
  }
  return files;
}

function main() {
  const files = listRepoFiles();
  const violations = findViolations(files);
  if (violations.length === 0) {
    console.log(`教材チェック: 問題なし（${files.length} ファイル）`);
    return;
  }
  console.error(`教材チェック: 教材が混ざっている疑いがあります（${violations.length} 件）。コミット・公開しないでください（CLAUDE.md）`);
  for (const { path, reason } of violations) console.error(`- ${path}: ${reason}`);
  process.exitCode = 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) main();
