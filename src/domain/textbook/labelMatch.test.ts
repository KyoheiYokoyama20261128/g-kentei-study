import { describe, expect, it } from 'vitest';
import { afterLabel, compactText, findAnswerLabel, textShape } from './labelMatch';
import { ANSWER_LABEL, ANSWER_PREFIX_MAX, choiceLabelPattern, CORRECT_MARK, OVERALL_LABEL } from './textbookFormat';

const findAnswer = (text: string) => findAnswerLabel(text, ANSWER_LABEL, ANSWER_PREFIX_MAX);

describe('compactText', () => {
  it('字を普通の形に直し、空白と幅の無い字を除く。元の文の位置も持つ', () => {
    const compact = compactText('ア ：\u200b【正】');
    expect(compact.text).toBe('ア:【正】');
    // 「:」は元の文の「：」（2文字目まで）から作った
    expect(compact.ends).toEqual([1, 3, 5, 6, 7]);
    expect(compactText('ｱ\u3000:').text).toBe('ア:');
  });
});

describe('afterLabel', () => {
  it('先頭の印の後ろの元の文を返す（字の間の空白・全角と半角の違いは気にしない）', () => {
    expect(afterLabel('ア：架空の文', choiceLabelPattern('ア'))).toBe('架空の文');
    expect(afterLabel('ア ： 架空の文 です', choiceLabelPattern('ア'))).toBe('架空の文 です');
    expect(afterLabel('ｱ:架空の文', choiceLabelPattern('ア'))).toBe('架空の文');
    expect(afterLabel('総 合 解 説 ： 架空の文', OVERALL_LABEL)).toBe('架空の文');
    expect(afterLabel('【 正 】 架空の文', CORRECT_MARK)).toBe('架空の文');
  });

  it('先頭が印でなければ null', () => {
    expect(afterLabel('イ：架空の文', choiceLabelPattern('ア'))).toBeNull();
    expect(afterLabel('架空の文ア：', choiceLabelPattern('ア'))).toBeNull();
    expect(afterLabel('アの文', choiceLabelPattern('ア'))).toBeNull();
  });
});

describe('findAnswerLabel', () => {
  it('「正答：」と後ろの記号を読む（空白・半角・前の短い見出しがあってもよい）', () => {
    expect(findAnswer('正答：ウ')).toEqual({ prefixLength: 0, answerLabel: 'ウ' });
    expect(findAnswer('正 答 ： ｳ')).toEqual({ prefixLength: 0, answerLabel: 'ウ' });
    expect(findAnswer('No.0001 正答：エ')).toEqual({ prefixLength: 7, answerLabel: 'エ' });
    expect(findAnswer('正答：？')).toEqual({ prefixLength: 0, answerLabel: null });
  });

  it('文の中の言葉（前が長い・句点を含む）は印とみなさない', () => {
    expect(findAnswer('架空の説明である。正答：ア')).toBeNull();
    expect(findAnswer(`${'架'.repeat(ANSWER_PREFIX_MAX + 1)}正答：ア`)).toBeNull();
    expect(findAnswer('正答はアである')).toBeNull();
  });
});

describe('textShape（調査用。教材の文を出さない）', () => {
  it('印に使う字と ASCII の記号だけそのまま、ほかは字の種類にする', () => {
    expect(textShape('正答：ウ', 12)).toBe('正 答 ： カ');
    expect(textShape('No.0001 正答', 12)).toBe('A A . 0 0 0 0 _ 正 答');
    expect(textShape('架空のみかん法', 12)).toBe('漢 漢 か か か か 漢');
  });

  it('普通でない字は符号で示し、長ければ切る', () => {
    expect(textShape('\u2f00\ue001\u3000', 12)).toBe('U+2F00 U+E001 U+3000');
    expect(textShape('あいうえお', 3)).toBe('か か か …');
  });
});
