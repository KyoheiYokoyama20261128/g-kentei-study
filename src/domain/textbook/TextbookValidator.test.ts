import { describe, expect, it } from 'vitest';
import { CHOICE_KEYS } from '../question/ChoiceKey';
import { difficultyFromLabel } from '../question/Difficulty';
import { fictionalQuestion, fictionalTextbookPages, type FictionalTextbookOptions } from '../../testing/fictionalTextbook';
import { parseTextbook, type ParsedTextbook, type QuestionDraft } from './TextbookParser';
import { validateTextbook } from './TextbookValidator';

const parse = (options: FictionalTextbookOptions = {}): ParsedTextbook => parseTextbook(fictionalTextbookPages(options), { fileName: 'fictional.pdf' });
const validate = (options: FictionalTextbookOptions = {}) => validateTextbook(parse(options), 'GK02');

/** 下書きの一部を差し替えた教材（parse の結果をもとに） */
function withDrafts(parsed: ParsedTextbook, change: (draft: QuestionDraft) => QuestionDraft): ParsedTextbook {
  return { ...parsed, drafts: parsed.drafts.map(change) };
}

describe('validateTextbook: 全問合格', () => {
  const report = validate();

  it('150問すべて合格し、問題点・参考は無い', () => {
    expect(report.isComplete()).toBe(true);
    expect(report.expectedCount).toBe(150);
    expect(report.foundCount).toBe(150);
    expect(report.questions).toHaveLength(150);
    expect(report.problems).toEqual([]);
    expect(report.bookIssues).toEqual([]);
    expect(report.notes).toEqual([]);
    expect(report.failedNumbers()).toEqual([]);
  });

  it('合格した問題は、元の架空の問題と同じ中身になる', () => {
    for (const question of report.questions) {
      const q = fictionalQuestion(question.number);
      expect(question.toSnapshot()).toEqual({
        id: `GK02-${String(q.number).padStart(4, '0')}`,
        subject: 'GK02',
        number: q.number,
        majorCategory: q.major,
        minorCategory: q.minor,
        difficulty: difficultyFromLabel(q.difficultyLabel),
        stem: q.stem,
        choices: CHOICE_KEYS.map((key, i) => ({ key, text: q.choices[i], explanation: q.explanations[i] })),
        correctKey: q.correctKey,
        overallExplanation: q.overallExplanation,
        syllabusNote: q.syllabusNote,
        reference: null,
        source: 'textbook',
      });
    }
  });

  it('年・分類の折り返し・文中の記号・著作権表示の位置が揺れても全問合格する', () => {
    const shaken = validate({ footerY: 560, corrupt: { yearStem: [1, 2], wrapCategory: [3], labelLikeLine: [4] } });
    expect(shaken.isComplete()).toBe(true);
    expect(shaken.notes).toEqual([]);
  });
});

describe('validateTextbook: 問題ごとの問題点', () => {
  const report = validate({
    corrupt: {
      categoryUnreadable: [1],
      dropStem: [2],
      dropChoice: [{ number: 3, key: 'b' }],
      dropExplanation: [{ number: 4, key: 'd' }],
      extraCorrectMark: [5],
      noCorrectMark: [6],
      answerMismatch: [7],
      answerUnreadable: [8],
      dropAnswerLine: [9],
      dropOverall: [11],
    },
  });

  it('不合格の問題を番号と種類で出し、保存する問題から外す', () => {
    expect(report.problems).toEqual([
      { number: 1, kind: 'category-unreadable' },
      { number: 2, kind: 'stem-missing' },
      { number: 3, kind: 'choice-count' },
      { number: 4, kind: 'explanation-count' },
      { number: 5, kind: 'correct-mark-count' },
      { number: 6, kind: 'correct-mark-count' },
      { number: 7, kind: 'answer-mismatch' },
      { number: 8, kind: 'answer-missing' },
      // 「正答：」の行が無いページは2問とも右側を当てられない
      { number: 9, kind: 'answer-block-count' },
      { number: 10, kind: 'answer-block-count' },
      { number: 11, kind: 'overall-missing' },
    ]);
    expect(report.failedNumbers()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(report.questions).toHaveLength(139);
    expect(report.questions.map((q) => q.number)).not.toContain(9);
    expect(report.isComplete()).toBe(false);
  });

  it('番号は全部見つかっているので、冊の問題点は無い。内訳の参考は全問合格のときだけ見る', () => {
    expect(report.foundCount).toBe(150);
    expect(report.bookIssues).toEqual([]);
    expect(report.notes).toEqual([]);
  });

  it('1問に複数の問題点があれば全部出す', () => {
    const multi = validate({ corrupt: { dropStem: [12], dropOverall: [12], noCorrectMark: [12] } });
    expect(multi.problems).toEqual([
      { number: 12, kind: 'stem-missing' },
      { number: 12, kind: 'overall-missing' },
      { number: 12, kind: 'correct-mark-count' },
    ]);
    expect(multi.failedNumbers()).toEqual([12]);
  });

  it('問題点・冊の問題点・参考には番号と種類だけを入れ、教材の文を入れない', () => {
    const broken = validate({ corrupt: { dropStem: [1], omitQuestion: [2], duplicateNumber: [5], dropSyllabus: [8] } });
    const output = JSON.stringify([broken.problems, broken.bookIssues, broken.notes]);
    expect(output).not.toMatch(/みかん|架空|正答|解説/);
    for (const item of [...broken.problems, ...broken.bookIssues, ...broken.notes]) {
      for (const key of Object.keys(item)) expect(['number', 'kind', 'found']).toContain(key);
    }
  });
});

describe('validateTextbook: 冊の問題点', () => {
  it('欠番があれば数の食い違いと欠番を出し、ほかの問題は保存する', () => {
    const report = validate({ corrupt: { omitQuestion: [10] } });
    expect(report.foundCount).toBe(149);
    expect(report.bookIssues).toEqual([
      { kind: 'missing-number', number: 10 },
      { kind: 'count-mismatch', found: 149 },
    ]);
    expect(report.problems).toEqual([]);
    expect(report.questions).toHaveLength(149);
    expect(report.isComplete()).toBe(false);
  });

  it('同じ番号が2回出たら、どちらも保存しない', () => {
    const report = validate({ corrupt: { duplicateNumber: [20] } });
    expect(report.problems).toEqual([
      { number: 20, kind: 'duplicate-number' },
      { number: 20, kind: 'duplicate-number' },
    ]);
    expect(report.bookIssues).toEqual([
      { kind: 'missing-number', number: 21 },
      { kind: 'duplicate-number', number: 20 },
      { kind: 'count-mismatch', found: 149 },
    ]);
    expect(report.questions.map((q) => q.number)).not.toContain(20);
    expect(report.questions).toHaveLength(148);
    expect(report.failedNumbers()).toEqual([20]);
  });

  it('問題が無ければ no-questions だけ（数の食い違いは出さない）', () => {
    const report = validateTextbook(parseTextbook([], { fileName: 'GK01.pdf' }), 'GK01');
    expect(report.bookIssues).toEqual([{ kind: 'no-questions' }]);
    expect(report.foundCount).toBe(0);
    expect(report.isComplete()).toBe(false);
  });

  it('科目が分からなかった教材も、画面で選んだ科目で検証する（subject-unknown は外す）', () => {
    const parsed = parseTextbook(fictionalTextbookPages({ headerSubject: false }), { fileName: 'fictional.pdf' });
    expect(parsed.bookIssues).toEqual([{ kind: 'subject-unknown' }]);
    const report = validateTextbook(parsed, 'GK05');
    expect(report.isComplete()).toBe(true);
    expect(report.bookIssues).toEqual([]);
    expect(report.questions[0]!.id).toBe('GK05-0001');
    expect(report.questions.every((q) => q.subject === 'GK05')).toBe(true);
  });
});

describe('validateTextbook: 参考', () => {
  it('対象（シラバス）が無い問題は合格にし、参考として出す', () => {
    const report = validate({ corrupt: { dropSyllabus: [8] } });
    expect(report.isComplete()).toBe(true);
    expect(report.notes).toEqual([{ kind: 'syllabus-missing', number: 8 }]);
    expect(report.questions.find((q) => q.number === 8)!.syllabusNote).toBeNull();
  });

  it('「正答：」の行が番号の範囲の外にあれば参考として出す（保存は止めない）', () => {
    const report = validate({ corrupt: { rightOffset: [{ number: 17, dy: -20 }] } });
    expect(report.isComplete()).toBe(true);
    expect(report.notes).toEqual([{ kind: 'answer-block-position', number: 17 }]);
  });

  it('全問合格で難易度の内訳・大分類の数が要件と違えば参考として出す', () => {
    const parsed = parse();
    const allBasic = withDrafts(parsed, (d) => ({ ...d, category: { ...d.category!, difficulty: 'basic' } }));
    expect(validateTextbook(allBasic, 'GK02').notes).toEqual([{ kind: 'difficulty-distribution' }]);
    const sixMajors = withDrafts(parsed, (d) => (d.number === 1 ? { ...d, category: { ...d.category!, major: '架空の大分類F' } } : d));
    const report = validateTextbook(sixMajors, 'GK02');
    expect(report.notes).toEqual([{ kind: 'category-distribution' }]);
    expect(report.isComplete()).toBe(true);
  });
});

describe('validateTextbook: 確かめで足りない形', () => {
  it('作れない問題（空の分類など）は invalid-question として出し、取り込み全体は止めない', () => {
    const parsed = withDrafts(parse(), (d) => (d.number === 3 ? { ...d, category: { ...d.category!, minor: '  ' } } : d));
    const report = validateTextbook(parsed, 'GK02');
    expect(report.problems).toEqual([{ number: 3, kind: 'invalid-question' }]);
    expect(report.questions).toHaveLength(149);
  });
});
