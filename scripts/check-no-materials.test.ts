import { describe, expect, it } from 'vitest';
import { ANSWER_MARKERS, MATERIAL_NAMES, MAX_DATA_FILE_BYTES, findViolations } from './check-no-materials.mjs';

// 中身はすべて架空のもの。教材名はスクリプトが持つ文字コードの並びから作る（このファイル自身が引っかからないように）
const NAME = MATERIAL_NAMES[0] ?? '';

function file(path: string, content: string | Uint8Array = '') {
  return { path, content: typeof content === 'string' ? new TextEncoder().encode(content) : content };
}

function reasonsFor(path: string, content: string | Uint8Array = '') {
  return findViolations([file(path, content)]).map((v) => v.reason);
}

describe('findViolations', () => {
  it('ふつうのソース・設定・文書は通る', () => {
    expect(
      findViolations([
        file('src/main.tsx', 'export {};'),
        file('package.json', '{ "name": "g-kentei-study" }'),
        file('docs/design.md', '# 設計書\n正答： の行で区切る（形式の説明）'),
        file('src/testing/fictionalTextbook.ts', "const line = '【正】架空の選択肢';"),
        file('public/icons/icon-192.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0])),
      ]),
    ).toEqual([]);
  });

  it('教材名は CLAUDE.md と docs/requirements.md にだけ書ける', () => {
    expect(NAME.length).toBeGreaterThan(0);
    expect(reasonsFor('CLAUDE.md', `教材は「${NAME}」`)).toEqual([]);
    expect(reasonsFor('docs/requirements.md', `教材は「${NAME}」`)).toEqual([]);
    expect(reasonsFor('docs/design.md', `教材は「${NAME}」`)).toEqual(['教材名を含む']);
    expect(reasonsFor('src/config/subjects.ts', `// ${NAME}`)).toEqual(['教材名を含む']);
    expect(reasonsFor('docs/CLAUDE.md', NAME)).toEqual(['教材名を含む']);
  });

  it('教材名は半角カナ・間の空白でもすり抜けない', () => {
    const halfWidth = NAME.normalize('NFKC').replace(/[\u30a1-\u30f6\u30fc]/gu, (c) => toHalfWidthKatakana(c));
    expect(halfWidth).not.toBe(NAME);
    expect(reasonsFor('README.md', halfWidth)).toEqual(['教材名を含む']);
    expect(reasonsFor('README.md', [...NAME].join(' '))).toEqual(['教材名を含む']);
  });

  it('PDF は拡張子の大文字・小文字を問わず、中身が PDF なら拡張子が違っても見つける', () => {
    expect(reasonsFor('a.pdf')).toEqual(['PDF のファイル']);
    expect(reasonsFor('docs/B.PDF')).toEqual(['PDF のファイル']);
    expect(reasonsFor('docs/c.Pdf')).toEqual(['PDF のファイル']);
    expect(reasonsFor('public/sample.bin', '%PDF-1.7\n')).toEqual(['中身が PDF のファイル（拡張子が違う）']);
  });

  it('tests/fixtures/ の下のファイルを見つける', () => {
    expect(reasonsFor('tests/fixtures/readme.txt', 'x')).toEqual(['実物の教材の置き場所（tests/fixtures/）のファイル']);
  });

  it('追加問題ファイルと private/ の下のファイルを見つける', () => {
    expect(reasonsFor('T1.gkq.json', '{}')).toEqual(['追加問題ファイル（.gkq.json）']);
    expect(reasonsFor('E1.gke.json', '{}')).toEqual(['やさしい解説ファイル（.gke.json）']);
    expect(reasonsFor('private/notes.md', 'x')).toEqual(['作った追加問題・やさしい解説の置き場所（private/）のファイル']);
    expect(reasonsFor('private/T2.gkq.json', '{}')).toEqual([
      '追加問題ファイル（.gkq.json）',
      '作った追加問題・やさしい解説の置き場所（private/）のファイル',
    ]);
  });

  it('データファイルに教材の解説の印があれば見つける（ソースのテストの架空の問題は対象外）', () => {
    for (const marker of ANSWER_MARKERS) {
      expect(reasonsFor('data/extracted.json', `{"text":"${marker}架空"}`), marker).toEqual(['教材の解説の印（【正】など）を含む']);
    }
    expect(reasonsFor('notes.txt', '総合解説: 架空（半角のコロン）')).toEqual(['教材の解説の印（【正】など）を含む']);
    expect(reasonsFor('src/domain/textbook/TextbookParser.test.ts', "'【正】架空'")).toEqual([]);
  });

  it('大きなデータファイルを見つける（package-lock.json と、データでないファイルは除く）', () => {
    const big = 'x'.repeat(MAX_DATA_FILE_BYTES + 1);
    expect(reasonsFor('data/questions.json', big)).toEqual(['大きなデータファイル（201KB。上限 200KB）']);
    expect(reasonsFor('dump.CSV', big)).toHaveLength(1);
    expect(reasonsFor('package-lock.json', big)).toEqual([]);
    expect(reasonsFor('src/big.ts', big)).toEqual([]);
    expect(reasonsFor('data/ok.json', 'x'.repeat(MAX_DATA_FILE_BYTES))).toEqual([]);
  });

  it('見つけたものはファイルの名前と理由だけを返す（中身は返さない）', () => {
    const violations = findViolations([file('a.json', `{"q":"${NAME} 【正】架空の秘密の文"}`)]);
    expect(violations).toEqual([
      { path: 'a.json', reason: '教材名を含む' },
      { path: 'a.json', reason: '教材の解説の印（【正】など）を含む' },
    ]);
    expect(JSON.stringify(violations)).not.toContain('架空の秘密の文');
  });
});

/** 全角カタカナ1文字を半角カナにする（テスト用。濁点・半濁点は2文字になる） */
function toHalfWidthKatakana(c: string): string {
  const table: Record<string, string> = {
    ブ: 'ﾌﾞ',
    ー: 'ｰ',
    ト: 'ﾄ',
    キ: 'ｷ',
    ャ: 'ｬ',
    ン: 'ﾝ',
    プ: 'ﾌﾟ',
  };
  return table[c] ?? c;
}
