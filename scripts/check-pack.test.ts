import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { fictionalEasyFile, fictionalEasyFileText } from '../src/testing/fictionalEasyExplanations';
import { fictionalPack, fictionalPackText } from '../src/testing/fictionalPack';

// 架空の追加問題ファイルは、リポジトリの外（OS の一時フォルダ）にだけ書く（*.gkq.json はリポジトリに置かない）
const dir = mkdtempSync(join(tmpdir(), 'check-pack-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function run(...files: string[]) {
  const result = spawnSync(process.execPath, ['scripts/check-pack.mjs', ...files], { encoding: 'utf8' });
  return { status: result.status, out: result.stdout + result.stderr };
}

function write(name: string, text: string): string {
  const path = join(dir, name);
  writeFileSync(path, text);
  return path;
}

describe('npm run check:pack（追加問題ファイルの検証。design.md 4.8）', () => {
  it('全問合格なら ✓ と記号・数を出して 0 で終わる', () => {
    const { status, out } = run(write('T1.gkq.json', fictionalPackText({ count: 12 })));
    expect(status).toBe(0);
    expect(out).toContain('✓');
    expect(out).toContain('T1・12問中12問（全問合格）');
  });

  it('問題点があれば ID と理由だけを出して 1 で終わる（問題の文・名前は出さない）', () => {
    const pack = fictionalPack({ count: 3, title: '架空の教科書の名前' });
    const broken = { ...pack, questions: [pack.questions[0], { ...pack.questions[1], stem: '' }, { ...pack.questions[2], id: 'GK01-0003' }] };
    const ok = write('T2.gkq.json', fictionalPackText({ code: 'T2', count: 2 }));
    const { status, out } = run(ok, write('broken.gkq.json', JSON.stringify(broken)));
    expect(status).toBe(1);
    expect(out).toContain('T2・2問中2問（全問合格）');
    expect(out).toContain('T1・3問中1問');
    expect(out).toContain('T1-0002 項目が正しくありません（stem）');
    expect(out).toContain('GK01-0003 教材の問題の ID の形');
    expect(out).not.toContain('架空');
  });

  it('JSON でない・名前が .gkq.json でない・読めないファイルも 1 で終わる', () => {
    const { status, out } = run(write('T3.gkq.json', '{'), write('T4.json', fictionalPackText({ code: 'T4' })), join(dir, 'missing.gkq.json'));
    expect(status).toBe(1);
    expect(out).toContain('JSON として読めませんでした');
    expect(out).toContain('ファイルの名前が .gkq.json で終わっていません');
    expect(out).toContain('missing.gkq.json: 読めませんでした');
  });

  it('やさしい解説ファイルも format で見分けて検証する（design.md 4.9。問題の文・名前は出さない）', () => {
    const ok = write('E1.gke.json', fictionalEasyFileText([{ questionId: 'GK01-0001', correctKey: 'a' }]));
    const file = fictionalEasyFile([{ questionId: 'GK01-0002', correctKey: 'b' }]);
    const broken = write('E2.json', JSON.stringify({ ...file, items: [{ ...file.items[0], body: '' }] }));
    const { status, out } = run(ok, broken);
    expect(status).toBe(1);
    expect(out).toContain('やさしい解説・1件中1件（全件合格）');
    expect(out).toContain('GK01-0002 項目が正しくありません（body）');
    expect(out).toContain('ファイルの名前が .gke.json で終わっていません');
    expect(out).not.toContain('架空');
  });

  it('ファイルを渡さなければ使い方を出す', () => {
    const { status, out } = run();
    expect(status).toBe(2);
    expect(out).toContain('使い方');
  });
});
