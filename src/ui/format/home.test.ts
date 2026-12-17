import { describe, expect, it } from 'vitest';
import { accuracyText, skippedRecordsLines, subjectProgressText } from './home';

describe('ホームの表示', () => {
  it('科目の進み具合は「答えた問題 / 取り込んだ問題」', () => {
    expect(subjectProgressText({ answeredCount: 45, questionCount: 150 })).toBe('45 / 150問');
    expect(subjectProgressText({ answeredCount: 0, questionCount: 148 })).toBe('0 / 148問');
  });

  it('正答率は最新の回答が正解の割合。答えていなければ「—」', () => {
    expect(accuracyText({ answeredCount: 50, latestCorrectCount: 36 })).toBe('正答率 72%');
    expect(accuracyText({ answeredCount: 3, latestCorrectCount: 2 })).toBe('正答率 67%');
    expect(accuracyText({ answeredCount: 0, latestCorrectCount: 0 })).toBe('正答率 —');
  });

  it('読み込めなかったレコードの知らせ: 問題は科目を取り込み直す案内、回答・演習は数だけ', () => {
    expect(skippedRecordsLines({ questions: { count: 2, subjects: ['GK02', 'GK05'] }, records: 3 })).toEqual([
      '読み込めない問題が2問ありました。GK02（機械学習）・GK05（社会実装）を取り込み直してください',
      '読み込めない学習の記録が3件ありました。その記録は使わずに続けます',
    ]);
    expect(skippedRecordsLines({ questions: { count: 1, subjects: [] }, records: 0 })).toEqual([
      '読み込めない問題が1問ありました。教材を取り込み直してください',
    ]);
    expect(skippedRecordsLines({ questions: null, records: 1 })).toEqual(['読み込めない学習の記録が1件ありました。その記録は使わずに続けます']);
  });
});
