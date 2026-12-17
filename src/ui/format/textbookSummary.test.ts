import { describe, expect, it } from 'vitest';
import { importedAtText, importedNotice, textbookCountText } from './textbookSummary';

describe('取り込んだ冊の表示', () => {
  it('全問合格なら問題の数だけ、読めなかった問題があれば「保存した数 / 1冊の数」', () => {
    expect(textbookCountText({ questionCount: 150, problemCount: 0 })).toBe('150問');
    expect(textbookCountText({ questionCount: 148, problemCount: 2 })).toBe('148 / 150問');
  });

  it('取り込んだ日は端末の日付（日本時間）', () => {
    // 2026-12-16 15:30 UTC は日本時間の 12/17 0:30
    expect(importedAtText(new Date('2026-12-16T15:30:00Z'))).toBe('12/17 取り込み');
    expect(importedAtText(new Date('2026-12-16T14:59:00Z'))).toBe('12/16 取り込み');
  });

  it('保存した後の知らせ', () => {
    expect(importedNotice({ textbooks: 2, packs: 0, questions: 298 })).toBe('2冊・298問を保存しました');
    expect(importedNotice({ textbooks: 0, packs: 1, questions: 12 })).toBe('追加1件・12問を保存しました');
  });
});
