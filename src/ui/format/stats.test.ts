import { describe, expect, it } from 'vitest';
import type { StatsCounts } from '../../domain/learning/LearningStats';
import { LocalDate } from '../../domain/shared/LocalDate';
import {
  accuracyText,
  averageText,
  firstAttemptDetailText,
  firstAttemptText,
  latestComparisonText,
  paceComparisonText,
  reasonParts,
  repeatedRuleText,
  slowRuleText,
  statsDetailText,
  weekRangeText,
} from './stats';

const counts = (change: Partial<StatsCounts> = {}): StatsCounts => ({
  questionCount: 150,
  answeredCount: 45,
  latestCorrectCount: 32,
  firstCorrectCount: 27,
  attemptCount: 60,
  correctAttemptCount: 39,
  mistakeCount: 13,
  totalElapsedMs: 60 * 52_000,
  slowCount: 4,
  repeatedMistakeCount: 2,
  ...change,
});

describe('reasonParts', () => {
  it('理由ごとの文を折り返すかたまりに分けて（正答率は四捨五入）', () => {
    expect(reasonParts({ kind: 'low-accuracy', accuracy: 12 / 25, answeredCount: 25 })).toEqual(['正答率 48%', '（回答済み 25問）']);
    const first = { kind: 'low-first-accuracy', firstAccuracy: 0.4, accuracy: 0.8, count: 12 } as const;
    expect(reasonParts({ ...first, rest: 'unanswered' })).toEqual(['初回の正答率 40%', '（今は 80%）', '未回答 12問']);
    expect(reasonParts({ ...first, rest: 'mistakes' }).at(-1)).toBe('間違いノート 12問');
    expect(reasonParts({ kind: 'unanswered', count: 22 })).toEqual(['未回答 22問']);
    expect(reasonParts({ kind: 'mistakes', count: 4 })).toEqual(['間違いノート 4問']);
  });
});

describe('accuracyText / statsDetailText', () => {
  it('正答率は最新の回答で、すべての回答の正答率は参考に添える', () => {
    expect(accuracyText(counts())).toBe('71%');
    expect(statsDetailText(counts())).toBe('回答済み 45 / 150問・すべての回答では 65%・平均 52秒');
  });

  it('答えていなければ「—」と回答済みだけ', () => {
    const none = counts({ answeredCount: 0, latestCorrectCount: 0, firstCorrectCount: 0, attemptCount: 0, correctAttemptCount: 0, mistakeCount: 0, totalElapsedMs: 0, slowCount: 0, repeatedMistakeCount: 0 });
    expect(accuracyText(none)).toBe('—');
    expect(statsDetailText(none)).toBe('回答済み 0 / 150問');
    expect(averageText(none)).toBeNull();
  });
});

describe('解くペース（PR 21）', () => {
  it('平均は1回の回答あたり。1分を超えたら分と秒', () => {
    expect(averageText(counts())).toBe('1問あたり 平均 52秒');
    expect(averageText(counts({ attemptCount: 2, totalElapsedMs: 130_000 }))).toBe('1問あたり 平均 1分05秒');
  });

  it('本番のペースとは秒にそろえて比べる（同じなら以内）', () => {
    const pace = (100 * 60_000) / 145;
    expect(paceComparisonText(52_000, pace)).toBe('本番のペース（約41秒）より 11秒遅いです。');
    expect(paceComparisonText(41_400, pace)).toBe('本番のペース（約41秒）以内です。');
    expect(paceComparisonText(30_000, pace)).toBe('本番のペース（約41秒）以内です。');
  });

  it('同じ誤りの決まりは回数から（PR 22）', () => {
    expect(repeatedRuleText(2)).toBe('間違いノートにある問題のうち、同じ誤りの肢を2回以上選んだ問題です。思い込みで間違えているかもしれません。間違いノートを卒業すると外れます。');
  });

  it('時間がかかった問題の決まりはしきい値から', () => {
    expect(slowRuleText('g-kentei')).toBe('正解したけれど、最後に答えたときに60秒より長くかかった問題です。次に60秒以内で正解すると外れます。');
    expect(slowRuleText('sg')).toContain('2分00秒（科目B は 7分30秒）より長く');
  });
});

describe('実力の目安（PR 30）', () => {
  it('割合・正解の数・最新の回答との比べ', () => {
    const first = { answeredCount: 45, firstCorrectCount: 29 };
    expect(firstAttemptText(first)).toBe('64%');
    expect(firstAttemptDetailText(first)).toBe('29 / 45問 正解');
    expect(latestComparisonText(counts())).toBe('最新の回答での正答率は 71%です。');
    expect(firstAttemptText({ answeredCount: 0, firstCorrectCount: 0 })).toBe('—');
  });

  it('週は始まりと終わりの日付（年をまたいでも）', () => {
    expect(weekRangeText({ startsOn: LocalDate.of(2026, 12, 6) })).toBe('12/6〜12/12');
    expect(weekRangeText({ startsOn: LocalDate.of(2026, 12, 27) })).toBe('12/27〜1/2');
  });
});
