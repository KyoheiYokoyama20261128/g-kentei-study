import { describe, expect, it } from 'vitest';
import { slowAnswerMsOf } from './slowAnswer';

describe('slowAnswerMsOf（PR 21・35）', () => {
  it('G検定は60秒、情報セキュリティマネジメント試験の科目A は2分、科目B は7分30秒', () => {
    expect((['GK01', 'GK06', 'SG01', 'SG05', 'SG06'] as const).map(slowAnswerMsOf)).toEqual([60_000, 60_000, 120_000, 120_000, 450_000]);
  });
});
