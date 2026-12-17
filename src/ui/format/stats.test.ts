import { describe, expect, it } from 'vitest';
import type { StatsCounts } from '../../domain/learning/LearningStats';
import { accuracyText, reasonParts, statsDetailText } from './stats';

const counts = (change: Partial<StatsCounts> = {}): StatsCounts => ({
  questionCount: 150,
  answeredCount: 45,
  latestCorrectCount: 32,
  attemptCount: 60,
  correctAttemptCount: 39,
  mistakeCount: 13,
  ...change,
});

describe('reasonParts', () => {
  it('理由ごとの文を折り返すかたまりに分けて（正答率は四捨五入）', () => {
    expect(reasonParts({ kind: 'low-accuracy', accuracy: 12 / 25, answeredCount: 25 })).toEqual(['正答率 48%', '（回答済み 25問）']);
    expect(reasonParts({ kind: 'unanswered', count: 22 })).toEqual(['未回答 22問']);
    expect(reasonParts({ kind: 'mistakes', count: 4 })).toEqual(['間違いノート 4問']);
  });
});

describe('accuracyText / statsDetailText', () => {
  it('正答率は最新の回答で、すべての回答の正答率は参考に添える', () => {
    expect(accuracyText(counts())).toBe('71%');
    expect(statsDetailText(counts())).toBe('回答済み 45 / 150問・すべての回答では 65%');
  });

  it('答えていなければ「—」と回答済みだけ', () => {
    const none = counts({ answeredCount: 0, latestCorrectCount: 0, attemptCount: 0, correctAttemptCount: 0, mistakeCount: 0 });
    expect(accuracyText(none)).toBe('—');
    expect(statsDetailText(none)).toBe('回答済み 0 / 150問');
  });
});
