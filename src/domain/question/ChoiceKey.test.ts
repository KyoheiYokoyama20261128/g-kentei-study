import { describe, expect, it } from 'vitest';
import { CHOICE_KEYS, choiceKeyFromLabel, isChoiceKey, labelOfChoiceKey } from './ChoiceKey';
import { difficultyFromLabel } from './Difficulty';
import { isSubjectCode } from './SubjectCode';

describe('ChoiceKey', () => {
  it('教材の記号ア〜エと a〜d を対応づける', () => {
    expect(['ア', 'イ', 'ウ', 'エ'].map(choiceKeyFromLabel)).toEqual(['a', 'b', 'c', 'd']);
    expect(CHOICE_KEYS.map(labelOfChoiceKey)).toEqual(['ア', 'イ', 'ウ', 'エ']);
    expect(choiceKeyFromLabel('オ')).toBeNull();
    expect(choiceKeyFromLabel('a')).toBeNull();
    expect(isChoiceKey('d')).toBe(true);
    expect(isChoiceKey('e')).toBe(false);
  });
});

describe('Difficulty', () => {
  it('教材の文字（基礎・標準・応用）から', () => {
    expect(difficultyFromLabel('基礎')).toBe('basic');
    expect(difficultyFromLabel(' 標準 ')).toBe('standard');
    expect(difficultyFromLabel('応用')).toBe('advanced');
    expect(difficultyFromLabel('発展')).toBeNull();
  });
});

describe('SubjectCode', () => {
  it('GK01〜GK06 だけ', () => {
    expect(isSubjectCode('GK01')).toBe(true);
    expect(isSubjectCode('GK06')).toBe(true);
    expect(isSubjectCode('GK07')).toBe(false);
    expect(isSubjectCode('gk01')).toBe(false);
  });
});
