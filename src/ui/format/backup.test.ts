import { describe, expect, it } from 'vitest';
import { backupContentText, exportedNotice, lastBackupText, restoreConfirmMessage, restoredNotice } from './backup';

// 日本時間 2026-12-17 09:05
const summary = { exportedAt: new Date('2026-12-17T00:05:00.000Z'), answerCount: 120, bookmarkCount: 5 };

describe('バックアップの表示', () => {
  it('中身は回答とブックマークの数', () => {
    expect(backupContentText(summary)).toBe('回答 120件・ブックマーク 5件');
  });

  it('書き出した後の知らせは、共有シートとダウンロードで言い分ける。閉じたときは出さない', () => {
    expect(exportedNotice('shared', 'b.json', summary)).toBe('「b.json」を書き出しました（回答 120件・ブックマーク 5件）');
    expect(exportedNotice('downloaded', 'b.json', summary)).toBe('「b.json」をダウンロードしました（回答 120件・ブックマーク 5件）');
    expect(exportedNotice('cancelled', 'b.json', summary)).toBeNull();
  });

  it('読み込む前の確認には、消えるものと、ファイルの書き出した日時（端末の時刻）と中身を出す', () => {
    expect(restoreConfirmMessage('b.json', summary)).toBe(
      '今の学習の記録（回答・ブックマーク）と設定は消え、「b.json」の内容に置き換わります。このファイルは 2026/12/17 09:05 に書き出したもので、回答 120件・ブックマーク 5件です。',
    );
  });

  it('読み込んだ後の知らせ', () => {
    expect(restoredNotice(summary)).toBe('バックアップを読み込みました（回答 120件・ブックマーク 5件）');
  });

  it('前回の書き出しの日時（端末ローカル）。まだなら「まだありません」', () => {
    expect(lastBackupText(null)).toBe('前回の書き出し: まだありません');
    expect(lastBackupText(new Date('2026-12-17T12:05:00.000Z'))).toBe('前回の書き出し: 2026/12/17 21:05');
  });
});
