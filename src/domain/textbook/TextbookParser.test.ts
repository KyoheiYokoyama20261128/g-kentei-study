import { describe, expect, it } from 'vitest';
import { CHOICE_KEYS } from '../question/ChoiceKey';
import { difficultyFromLabel } from '../question/Difficulty';
import { fictionalQuestion, fictionalTextbookPages, PAGE_HEIGHT, PAGE_WIDTH, type FictionalTextbookOptions } from '../../testing/fictionalTextbook';
import type { PageText } from './PageText';
import { parseTextbook, type QuestionDraft } from './TextbookParser';

const FILE = 'fictional.pdf';
const parse = (options: FictionalTextbookOptions = {}, fileName = FILE) => parseTextbook(fictionalTextbookPages(options), { fileName });

/** 架空の1問を、解析の結果と同じ形にしたもの（期待値） */
function expectedDraft(number: number): Omit<QuestionDraft, 'pageNumber' | 'answerBlockOutsideRegion'> {
  const q = fictionalQuestion(number);
  return {
    number,
    category: { major: q.major, minor: q.minor, difficulty: difficultyFromLabel(q.difficultyLabel)! },
    stem: q.stem,
    choices: CHOICE_KEYS.map((key, i) => ({ key, text: q.choices[i]! })),
    answerBlockFound: true,
    answerKey: q.correctKey,
    explanations: CHOICE_KEYS.map((key, i) => ({ key, mark: key === q.correctKey ? 'correct' : 'wrong', text: q.explanations[i]! })),
    overallExplanation: q.overallExplanation,
    syllabusNote: q.syllabusNote,
  };
}

function draftOf(drafts: readonly QuestionDraft[], number: number): QuestionDraft {
  const found = drafts.filter((d) => d.number === number);
  if (found.length !== 1) throw new Error(`${number} の下書きが ${found.length} 件`);
  return found[0]!;
}

describe('parseTextbook: 全問を読める教材', () => {
  const parsed = parse();

  it('150問を番号の順に読み、冊の問題点は無い', () => {
    expect(parsed.subject).toBe('GK02');
    expect(parsed.bookIssues).toEqual([]);
    expect(parsed.drafts.map((d) => d.number)).toEqual(Array.from({ length: 150 }, (_, i) => i + 1));
  });

  it('分類・問題文・選択肢・正答・肢ごとの解説・総合解説・対象を元の文のとおりに読む', () => {
    for (const draft of parsed.drafts) {
      expect(draft, `${draft.number}`).toMatchObject(expectedDraft(draft.number));
      expect(draft.answerBlockOutsideRegion, `${draft.number}`).toBe(false);
    }
  });

  it('英語の折り返しは空白でつなぎ、段落・箇条書き・丸数字は改行を残す', () => {
    expect(draftOf(parsed.drafts, 7).stem).toContain('gradient descent variant 7');
    expect(draftOf(parsed.drafts, 10).overallExplanation).toContain('\n・架空の要点その1。');
    expect(draftOf(parsed.drafts, 11).overallExplanation).toContain('\nここからは次の段落');
    expect(draftOf(parsed.drafts, 7).overallExplanation).toContain('\n①架空の手順その1。\n②架空の手順その2。');
  });

  it('見出し・ページ番号・著作権表示は問題に混ぜない', () => {
    const texts = parsed.drafts.flatMap((d) => [d.stem, ...d.choices.map((c) => c.text), ...d.explanations.map((e) => e.text), d.overallExplanation, d.syllabusNote]);
    for (const text of texts) {
      expect(text).not.toMatch(/架空の問題集|解答・解説|架空の出版社|無断転載|- \d+ -/);
    }
  });

  it('ページの番号を下書きに残す（表紙が1ページ目、1ページに2問）', () => {
    expect(draftOf(parsed.drafts, 1).pageNumber).toBe(2);
    expect(draftOf(parsed.drafts, 2).pageNumber).toBe(2);
    expect(draftOf(parsed.drafts, 150).pageNumber).toBe(76);
  });

  it('断片の並びの順に左右されない', () => {
    const reversed = fictionalTextbookPages().map((page) => ({ ...page, fragments: [...page.fragments].reverse() }));
    expect(parseTextbook(reversed, { fileName: FILE })).toEqual(parsed);
  });
});

describe('parseTextbook: 配置の揺れ', () => {
  it('著作権表示が下端の帯より上にあっても、問題に混ぜない', () => {
    const parsed = parse({ footerY: 560 });
    expect(parsed.bookIssues).toEqual([]);
    for (const n of [2, 4, 150]) expect(draftOf(parsed.drafts, n)).toMatchObject(expectedDraft(n));
  });

  it('分類の行が2行に折り返されていても読める', () => {
    const parsed = parse({ corrupt: { wrapCategory: [3, 4] } });
    expect(draftOf(parsed.drafts, 3)).toMatchObject(expectedDraft(3));
    expect(draftOf(parsed.drafts, 4)).toMatchObject(expectedDraft(4));
  });

  it('文中の「ウ：」のような行では、次に来るはずの記号でないので区切らない', () => {
    const draft = draftOf(parse({ corrupt: { labelLikeLine: [5] } }).drafts, 5);
    expect(draft.choices.map((c) => c.key)).toEqual(['a', 'b', 'c', 'd']);
    expect(draft.choices[0]!.text).toBe(`${fictionalQuestion(5).choices[0]}ウ：架空の注記（選択肢の続き）。`);
    expect(draft.choices[2]!.text).toBe(fictionalQuestion(5).choices[2]);
  });

  it('右の「正答：」の行が番号の範囲の外にあれば、参考として印を付ける（当てるのは上から順）', () => {
    const draft = draftOf(parse({ corrupt: { rightOffset: [{ number: 17, dy: -20 }] } }).drafts, 17);
    expect(draft).toMatchObject(expectedDraft(17));
    expect(draft.answerBlockOutsideRegion).toBe(true);
  });
});

describe('parseTextbook: 年の誤認', () => {
  it('左端の「2026」（表紙・問題文の先頭の年）を番号と取り違えない', () => {
    const parsed = parse({ corrupt: { yearStem: [1, 31, 150] } });
    expect(parsed.bookIssues).toEqual([]);
    expect(parsed.drafts).toHaveLength(150);
    for (const n of [1, 31, 150]) {
      expect(draftOf(parsed.drafts, n)).toMatchObject({ ...expectedDraft(n), stem: `2026年に発表された${fictionalQuestion(n).stem}` });
    }
    expect(draftOf(parsed.drafts, 2)).toMatchObject(expectedDraft(2));
  });
});

describe('parseTextbook: 番号の数え直し', () => {
  it('番号が抜けていたら欠番として出し、その次の番号から数え直す', () => {
    const parsed = parse({ corrupt: { omitQuestion: [10, 11, 99] } });
    expect(parsed.bookIssues).toEqual([
      { kind: 'missing-number', number: 10 },
      { kind: 'missing-number', number: 11 },
      { kind: 'missing-number', number: 99 },
    ]);
    expect(parsed.drafts).toHaveLength(147);
    for (const n of [9, 12, 98, 100, 150]) expect(draftOf(parsed.drafts, n)).toMatchObject(expectedDraft(n));
  });

  it('番号が読めない問題は欠番になり、同じページの右側を当てられなくなる', () => {
    const parsed = parse({ corrupt: { dropNumberFragment: [2] } });
    expect(parsed.bookIssues).toEqual([{ kind: 'missing-number', number: 2 }]);
    // 1 の範囲に 2 の左側が混ざるが、右の区切り（2つ）と番号（1つ）の数が合わないので右側は当てない
    expect(draftOf(parsed.drafts, 1).answerBlockFound).toBe(false);
    expect(draftOf(parsed.drafts, 3)).toMatchObject(expectedDraft(3));
  });

  it('最後の方の問題が無ければ、残りを欠番として出す', () => {
    const parsed = parse({ count: 148 });
    expect(parsed.bookIssues).toEqual([
      { kind: 'missing-number', number: 149 },
      { kind: 'missing-number', number: 150 },
    ]);
  });

  it('同じ番号が2回出たら重複として出し、どちらも下書きに残す（後ろの問題に混ぜない）', () => {
    const parsed = parse({ corrupt: { duplicateNumber: [20] } });
    expect(parsed.bookIssues).toEqual([
      { kind: 'missing-number', number: 21 },
      { kind: 'duplicate-number', number: 20 },
    ]);
    const twenties = parsed.drafts.filter((d) => d.number === 20);
    expect(twenties).toHaveLength(2);
    expect(twenties[0]).toMatchObject(expectedDraft(20));
    expect(twenties[1]).toMatchObject({ ...expectedDraft(21), number: 20 });
    expect(draftOf(parsed.drafts, 22)).toMatchObject(expectedDraft(22));
  });
});

describe('parseTextbook: 壊れた問題の下書き', () => {
  it('選択肢・肢ごとの解説が欠けると、次に来るはずの記号が無いので数が足りなくなる', () => {
    const parsed = parse({ corrupt: { dropChoice: [{ number: 3, key: 'b' }], dropExplanation: [{ number: 4, key: 'd' }] } });
    expect(draftOf(parsed.drafts, 3).choices.map((c) => c.key)).toEqual(['a']);
    expect(draftOf(parsed.drafts, 4).explanations.map((e) => e.key)).toEqual(['a', 'b', 'c']);
  });

  it('読めない欄は null にする', () => {
    const parsed = parse({ corrupt: { dropStem: [5], dropOverall: [6], dropSyllabus: [7], categoryUnreadable: [8], answerUnreadable: [9] } });
    expect(draftOf(parsed.drafts, 5).stem).toBeNull();
    expect(draftOf(parsed.drafts, 6).overallExplanation).toBeNull();
    expect(draftOf(parsed.drafts, 7).syllabusNote).toBeNull();
    expect(draftOf(parsed.drafts, 8)).toMatchObject({ category: null, stem: fictionalQuestion(8).stem });
    expect(draftOf(parsed.drafts, 9)).toMatchObject({ answerKey: null, answerBlockFound: true });
  });

  it('「正答：」の行が無いページは、そのページの2問とも右側を当てない', () => {
    const parsed = parse({ corrupt: { dropAnswerLine: [9] } });
    expect(draftOf(parsed.drafts, 9)).toMatchObject({ answerBlockFound: false, answerKey: null, explanations: [], overallExplanation: null });
    expect(draftOf(parsed.drafts, 10).answerBlockFound).toBe(false);
    expect(draftOf(parsed.drafts, 11)).toMatchObject(expectedDraft(11));
  });
});

describe('parseTextbook: 右側の印の書き方の違い（PDF の作り方・取り出し方による）', () => {
  it.each(['prefixed', 'spaced', 'compat'] as const)('%s でも全問を元の文のとおりに読む', (labelStyle) => {
    const parsed = parse({ labelStyle });
    expect(parsed.bookIssues).toEqual([]);
    expect(parsed.pageChecks).toEqual([]);
    expect(parsed.drafts).toHaveLength(150);
    for (const draft of parsed.drafts) expect(draft, `${draft.number}`).toMatchObject(expectedDraft(draft.number));
  });
});

describe('parseTextbook: 調査用の情報（「正答：」の数が合わないページ）', () => {
  it('合わないページだけ、数と字の種類を残す（教材の文は入れない）', () => {
    const parsed = parse({ corrupt: { dropAnswerLine: [9] } });
    expect(parsed.pageChecks).toHaveLength(1);
    const check = parsed.pageChecks[0]!;
    // 表紙が1ページ目、2問ずつなので 9・10 は6ページ目
    expect(check).toMatchObject({ pageNumber: 6, questions: 2, answerLines: 1, rightWithWord: 1, leftWithWord: 0 });
    expect(check.rightLines).toBeGreaterThan(10);
    // 見出し「解答・解説（架空）」と 10 の「正答：」の行
    expect(check.rightWithChar).toBeGreaterThanOrEqual(2);
    expect(check.answerCharShape).toBe('解 答 ・ 解 説 U+FF08 漢 漢');
    expect(check.topShapes).toHaveLength(2);
    expect(check.topShapes[0]).toMatch(/^カ ： 【 [正漢] 】/u);
  });

  it('合っていれば残さない', () => {
    expect(parse().pageChecks).toEqual([]);
  });
});

describe('parseTextbook: 科目', () => {
  it('見出しの科目コードを、ファイル名より先に使う', () => {
    expect(parse({ subject: 'GK05' }, 'GK01_fictional.pdf').subject).toBe('GK05');
  });

  it('見出しに無ければファイル名から探す（コードが1つだけのとき）', () => {
    expect(parse({ headerSubject: false }, 'gk03_fictional.pdf').subject).toBe('GK03');
    const unknown = parse({ headerSubject: false }, 'GK01-GK02.pdf');
    expect(unknown.subject).toBeNull();
    expect(unknown.bookIssues).toEqual([{ kind: 'subject-unknown' }]);
    expect(unknown.drafts).toHaveLength(150);
  });

  it('見出しの科目コードが同じ数ずつなら見出しでは決めない', () => {
    const page = (pageNumber: number, code: string): PageText => ({
      pageNumber,
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
      fragments: [{ text: `${code} 架空の見出し`, x: 40, y: 30, width: 100, height: 11 }],
    });
    expect(parseTextbook([page(1, 'GK01'), page(2, 'GK02')], { fileName: 'GK04.pdf' }).subject).toBe('GK04');
    expect(parseTextbook([page(1, 'GK01'), page(2, 'GK02'), page(3, 'GK02')], { fileName: 'GK04.pdf' }).subject).toBe('GK02');
  });
});

describe('parseTextbook: 問題が無い', () => {
  it('ページが無い・番号が1つも無ければ no-questions（欠番は並べない）', () => {
    expect(parseTextbook([], { fileName: 'GK01.pdf' })).toEqual({ subject: 'GK01', drafts: [], bookIssues: [{ kind: 'no-questions' }], pageChecks: [] });
    const coverOnly = fictionalTextbookPages().slice(0, 1);
    expect(parseTextbook(coverOnly, { fileName: FILE })).toEqual({ subject: 'GK02', drafts: [], bookIssues: [{ kind: 'no-questions' }], pageChecks: [] });
  });
});
