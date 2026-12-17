import { describe, expect, it } from 'vitest';
import { QUESTION_PROBLEM_KINDS } from '../../domain/textbook/importIssues';
import { parseTextbook } from '../../domain/textbook/TextbookParser';
import { validateTextbook } from '../../domain/textbook/TextbookValidator';
import { fictionalTextbookPages } from '../../testing/fictionalTextbook';
import {
  bookIssueLines,
  countText,
  formatNumber,
  noteLines,
  numberList,
  pageCheckLines,
  problemLines,
  progressText,
  questionProblemText,
  saveLabel,
  unsavableText,
} from './importReport';

describe('番号', () => {
  it('教材の4桁の形にする', () => {
    expect(formatNumber(3)).toBe('0003');
    expect(formatNumber(150)).toBe('0150');
  });

  it('多ければ「ほか n問」にまとめる', () => {
    expect(numberList([3, 50, 107])).toBe('0003・0050・0107');
    expect(numberList([1, 2, 3, 4], 2)).toBe('0001・0002 ほか2問');
  });
});

describe('問題点の文言', () => {
  it('すべての種類に文言がある', () => {
    for (const kind of QUESTION_PROBLEM_KINDS) expect(questionProblemText(kind)).not.toBe('');
  });

  it('問題ごとに番号と理由の1行にする（番号の順・同じ理由は1回）', () => {
    const lines = problemLines({
      problems: [
        { number: 107, kind: 'answer-mismatch' },
        { number: 42, kind: 'explanation-count' },
        { number: 42, kind: 'overall-missing' },
        { number: 42, kind: 'overall-missing' },
      ],
    });
    expect(lines).toEqual([
      { number: 42, text: '0042 肢ごとの解説がア〜エの4つそろっていません・総合解説が読めません' },
      { number: 107, text: '0107 正答と【正】の肢が違います' },
    ]);
  });

  it('冊の問題点: 欠番・重複は番号をまとめる', () => {
    expect(
      bookIssueLines([
        { kind: 'count-mismatch', found: 147 },
        { kind: 'missing-number', number: 3 },
        { kind: 'missing-number', number: 9 },
        { kind: 'duplicate-number', number: 20 },
      ]),
    ).toEqual(['問題が147問見つかりました（1冊150問のはず）', '見つからない番号: 0003・0009', '2回出てくる番号: 0020']);
    expect(bookIssueLines([{ kind: 'subject-unknown' }, { kind: 'no-questions' }])).toEqual([
      '科目が分かりませんでした',
      '教材の PDF として読めませんでした',
    ]);
  });

  it('参考: 種類ごとにまとめる', () => {
    expect(
      noteLines([
        { kind: 'syllabus-missing', number: 5 },
        { kind: 'difficulty-distribution' },
        { kind: 'syllabus-missing', number: 8 },
        { kind: 'answer-block-position', number: 12 },
        { kind: 'category-distribution' },
      ]),
    ).toEqual([
      '難易度の内訳が「基礎45・標準75・応用30」と違います',
      '大分類が「5つ・各30問」と違います',
      '「対象：」の行が無い問題: 0005・0008',
      '「正答：」の位置がずれている問題: 0012',
    ]);
  });

  it('架空の教材の結果の文言に、問題の文が入らない（番号と種類だけ）', () => {
    const parsed = parseTextbook(
      fictionalTextbookPages({ subject: 'GK02', corrupt: { dropOverall: [42], answerMismatch: [107], dropSyllabus: [9], omitQuestion: [3] } }),
      { fileName: 'x.pdf' },
    );
    const report = validateTextbook(parsed, 'GK02');
    const texts = [...problemLines(report).map((l) => l.text), ...bookIssueLines(report.bookIssues), ...noteLines(report.notes)];
    expect(texts.length).toBeGreaterThan(0);
    const questionTexts = parsed.drafts.flatMap((d) => [d.stem, d.overallExplanation, ...d.choices.map((c) => c.text)]);
    for (const text of texts) {
      for (const material of questionTexts) {
        if (material !== null && material.length >= 8) expect(text).not.toContain(material.slice(0, 8));
      }
    }
  });
});

describe('件数と進み具合', () => {
  it('「150問中148問」', () => {
    expect(countText({ expectedCount: 150, questions: Array.from({ length: 148 }) as never[] })).toBe('150問中148問');
  });

  it('保存のボタン', () => {
    expect(saveLabel({ textbooks: 2, packs: 0, questions: 298 })).toBe('保存する（2冊・298問）');
    expect(saveLabel({ textbooks: 2, packs: 1, questions: 310 })).toBe('保存する（2冊・追加1件・310問）');
    expect(saveLabel({ textbooks: 0, packs: 2, questions: 24 })).toBe('保存する（追加2件・24問）');
    expect(saveLabel({ textbooks: 1, packs: 0, questions: 150 }, true)).toBe('解析が終わると保存できます');
    expect(saveLabel({ textbooks: 0, packs: 0, questions: 0 })).toBe('保存できる教材がありません');
  });

  it('進み具合（ページの数が分かるまではページを出さない）', () => {
    expect(progressText(2, 6, 34, 77)).toBe('解析中 2 / 6冊　34 / 77ページ');
    expect(progressText(1, 1, 0, 0)).toBe('解析中 1 / 1冊');
  });
});

describe('調査用の情報（「正答：」の数が合わないページ）', () => {
  const check = {
    pageNumber: 6,
    questions: 2,
    answerLines: 0,
    rightLines: 30,
    rightWithWord: 0,
    rightWithChar: 1,
    leftWithWord: 0,
    topShapes: ['U+E001 U+E002 ： カ', ''],
    answerCharShape: '漢 答 ・ 漢 漢',
  };

  it('数と字の種類だけを並べる', () => {
    expect(pageCheckLines([check])).toEqual([
      [
        '6ページ: 問題2・「正答：」0・右の行30・「正答」を含む0・「答」を含む1・左の「正答」0',
        '右の先頭: U+E001 U+E002 ： カ ／ （なし）',
        '「答」の前後: 漢 答 ・ 漢 漢',
      ].join('\n'),
    ]);
  });

  it('多ければ最初のページだけ', () => {
    const lines = pageCheckLines([check, { ...check, pageNumber: 7 }, { ...check, pageNumber: 8 }], 2);
    expect(lines).toHaveLength(3);
    expect(lines.at(-1)).toBe('ほか1ページ');
  });

  it('架空の教材で「正答：」の行が無いページの情報に、問題の文が入らない', () => {
    const parsed = parseTextbook(fictionalTextbookPages({ corrupt: { dropAnswerLine: [9] } }), { fileName: 'fictional.pdf' });
    const text = pageCheckLines(parsed.pageChecks).join('\n');
    expect(text).toContain('6ページ: 問題2・「正答：」1');
    expect(text).not.toMatch(/みかん|架空|手法|データ/u);
  });
});

describe('保存できない冊の一言', () => {
  it('番号が見つかったのに1問も読めなかったのか、教材の形でないのかを分ける', () => {
    expect(unsavableText({ foundCount: 150 })).toBe('150問見つかりましたが、正しく読めた問題がありません');
    expect(unsavableText({ foundCount: 0 })).toBe('教材の PDF として読めませんでした');
  });
});
