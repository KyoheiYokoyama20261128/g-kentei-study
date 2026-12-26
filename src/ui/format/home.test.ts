import { describe, expect, it } from 'vitest';
import { accuracyText, backupReminderText, shortQuizNote, skippedRecordsLines, subjectProgressText, todayMenuText } from './home';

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

  it('今日のメニューは復習と新しい問題の数（0問の側は書かない）', () => {
    expect(todayMenuText({ review: 3, fresh: 12 })).toBe('復習 3問＋新しい問題 12問');
    expect(todayMenuText({ review: 0, fresh: 12 })).toBe('新しい問題 12問');
    expect(todayMenuText({ review: 4, fresh: 0 })).toBe('復習 4問');
  });

  it('バックアップの知らせ', () => {
    expect(backupReminderText({ kind: 'never', days: 9 })).toBe('まだバックアップを書き出していません。設定から書き出せます');
    expect(backupReminderText({ kind: 'stale', days: 9 })).toBe('前回のバックアップから9日たちました。設定から書き出せます');
  });
});

describe('shortQuizNote', () => {
  it('時間は設定の分から（PR 31）', () => {
    expect(shortQuizNote()).toBe('5分だけ解く: 復習を先に出し、5分たったところで終わります。');
  });
});
