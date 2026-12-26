import { describe, expect, it } from 'vitest';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import type { Question } from '../question/Question';
import type { SubjectCode } from '../question/SubjectCode';
import type { Answer } from './Answer';
import { LearningRecords } from './LearningRecords';
import { allAttemptsAccuracy, averageElapsedMs, categoriesOf, learningStats, recommend, unansweredCount, type DiagnosisRules } from './LearningStats';

// 架空の教材: 番号 1〜30 が大分類A、31〜60 が大分類B（難易度は番号の1の位で 1〜3 基礎・4〜8 標準・9〜0 応用）
const range = (subject: SubjectCode, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => fictionalQuestionModel(subject, from + i));

const RULES: DiagnosisRules = { minAnsweredForAccuracy: 5, weakAccuracyBelow: 0.7, weakFirstAccuracyBelow: 0.5, maxRecommendations: 3, quizLimit: 10 };

let minute = 0;
/** 問題に順に答える（correct の並びの分だけ。時刻は1分ずつ進める） */
function answers(question: Question, ...correct: boolean[]): Answer[] {
  return correct.map((c) => {
    minute += 1;
    return answerTo(question, { at: new Date(Date.UTC(2026, 11, 1, 0, minute)), correct: c });
  });
}

const byId = (questions: readonly Question[], id: string) => questions.find((q) => q.id === id)!;

describe('learningStats', () => {
  it('全体・科目（と分野）・難易度ごとに、問題数・回答済み・最新の回答が正解・すべての回答・間違いノートを数える', () => {
    // GK02 は大分類A（1〜3）と大分類B（31〜32）、GK01 は大分類A（1〜2）。渡す順はばらばらでもよい
    const questions = [...range('GK02', 31, 32), ...range('GK01', 1, 2), ...range('GK02', 1, 3)];
    const q = (id: string) => byId(questions, id);
    const records = LearningRecords.from([
      ...answers(q('GK02-0001'), false, true), // 最新は正解。間違いノートに残る（1回だけ正解）
      ...answers(q('GK02-0002'), false), // 間違いノート
      ...answers(q('GK02-0031'), true, true),
      ...answers(q('GK01-0001'), false, true, true), // 卒業
    ]);
    const stats = learningStats(questions, records);

    // 所要時間はどの回答も30秒（answerTo の既定）。60秒以下なので時間がかかった問題は無い
    expect(stats.total).toEqual({
      questionCount: 7,
      answeredCount: 4,
      latestCorrectCount: 3,
      firstCorrectCount: 1, // GK02-0031 だけ
      attemptCount: 8,
      correctAttemptCount: 5,
      mistakeCount: 2,
      totalElapsedMs: 8 * 30_000,
      slowCount: 0,
      repeatedMistakeCount: 0,
    });
    expect(stats.subjects.map((s) => s.subject)).toEqual(['GK01', 'GK02']);
    const gk02 = stats.subjects[1]!;
    expect(gk02).toMatchObject({ questionCount: 5, answeredCount: 3, latestCorrectCount: 2, attemptCount: 5, correctAttemptCount: 3, mistakeCount: 2 });
    expect(gk02.categories.map((c) => c.category)).toEqual([
      { subject: 'GK02', major: '架空の大分類A' },
      { subject: 'GK02', major: '架空の大分類B' },
    ]);
    expect(gk02.categories[0]).toMatchObject({ questionCount: 3, answeredCount: 2, latestCorrectCount: 1, attemptCount: 3, correctAttemptCount: 1, mistakeCount: 2 });
    expect(gk02.categories[1]).toMatchObject({ questionCount: 2, answeredCount: 1, latestCorrectCount: 1, attemptCount: 2, correctAttemptCount: 2, mistakeCount: 0 });
    expect(stats.subjects[0]!.categories.map((c) => c.category)).toEqual([{ subject: 'GK01', major: '架空の大分類A' }]);

    // 難易度: どの問題も番号の1の位が 1〜3 なので基礎
    expect(stats.difficulties.map((d) => [d.difficulty, d.questionCount, d.answeredCount])).toEqual([['basic', 7, 4]]);
  });

  it('所要時間の合計（すべての回答）と、時間がかかった問題（最新の回答が正解で60秒より長い）の数（PR 21）', () => {
    const questions = range('GK03', 1, 4);
    const q = (id: string) => byId(questions, id);
    const at = (m: number) => new Date(Date.UTC(2026, 11, 2, 0, m));
    const records = LearningRecords.from([
      answerTo(q('GK03-0001'), { at: at(1), correct: true, elapsedMs: 90_000 }), // 時間がかかった
      answerTo(q('GK03-0002'), { at: at(2), correct: false, elapsedMs: 90_000 }), // 間違いは入れない
      answerTo(q('GK03-0003'), { at: at(3), correct: true, elapsedMs: 90_000 }),
      answerTo(q('GK03-0003'), { at: at(4), correct: true, elapsedMs: 20_000 }), // 次に速く正解して外れた
    ]);
    const stats = learningStats(questions, records);
    expect(stats.total).toMatchObject({ attemptCount: 4, totalElapsedMs: 290_000, slowCount: 1 });
    expect(averageElapsedMs(stats.total)).toBe(72_500);
    expect(averageElapsedMs({ attemptCount: 0, totalElapsedMs: 0 })).toBeNull();
  });

  it('同じ誤りを繰り返した問題（間違いノートにあり、同じ誤りの肢を2回以上）の数（PR 22）', () => {
    const questions = range('GK04', 1, 3);
    const q = (id: string) => byId(questions, id);
    const wrongKey = (question: Question) => (['a', 'b', 'c', 'd'] as const).find((k) => k !== question.correctKey)!;
    const at = (m: number) => new Date(Date.UTC(2026, 11, 3, 0, m));
    const records = LearningRecords.from([
      answerTo(q('GK04-0001'), { at: at(1), chosenKey: wrongKey(q('GK04-0001')) }),
      answerTo(q('GK04-0001'), { at: at(2), chosenKey: wrongKey(q('GK04-0001')) }), // 同じ誤り
      answerTo(q('GK04-0002'), { at: at(3), chosenKey: wrongKey(q('GK04-0002')) }), // 1回だけ
    ]);
    expect(learningStats(questions, records).total.repeatedMistakeCount).toBe(1);
  });

  it('科目・難易度は問題があるものだけ。分野は大分類が問題の番号の順に初めて出てきた順', () => {
    const questions = [...range('GK05', 25, 34)];
    const stats = learningStats(questions, LearningRecords.from([]));
    expect(stats.subjects.map((s) => s.subject)).toEqual(['GK05']);
    expect(stats.subjects[0]!.categories.map((c) => c.category.major)).toEqual(['架空の大分類A', '架空の大分類B']);
    expect(stats.difficulties.map((d) => [d.difficulty, d.questionCount])).toEqual([
      ['basic', 3],
      ['standard', 5],
      ['advanced', 2],
    ]);
    expect(stats.total).toMatchObject({ questionCount: 10, answeredCount: 0, attemptCount: 0 });
  });

  it('いまある問題の記録だけを数える（取り込みを消した科目の回答は入らない）', () => {
    const gk01 = range('GK01', 1, 2);
    const gone = fictionalQuestionModel('GK03', 1);
    const stats = learningStats(gk01, LearningRecords.from([...answers(gk01[0]!, true), ...answers(gone, false)]));
    expect(stats.total).toMatchObject({ questionCount: 2, answeredCount: 1, attemptCount: 1, mistakeCount: 0 });
  });

  it('問題が無ければ空', () => {
    const stats = learningStats([], LearningRecords.from([]));
    expect(stats).toEqual({
      total: { questionCount: 0, answeredCount: 0, latestCorrectCount: 0, firstCorrectCount: 0, attemptCount: 0, correctAttemptCount: 0, mistakeCount: 0, totalElapsedMs: 0, slowCount: 0, repeatedMistakeCount: 0 },
      subjects: [],
      difficulties: [],
    });
  });
});

describe('allAttemptsAccuracy / unansweredCount', () => {
  it('すべての回答の正答率（答えていなければ null）と未回答の数', () => {
    expect(allAttemptsAccuracy({ attemptCount: 4, correctAttemptCount: 3 })).toBe(0.75);
    expect(allAttemptsAccuracy({ attemptCount: 0, correctAttemptCount: 0 })).toBeNull();
    expect(unansweredCount({ questionCount: 30, answeredCount: 8 })).toBe(22);
  });
});

describe('recommend', () => {
  // GK01・GK02・GK03 に大分類A（1〜10）と大分類B（31〜40）を10問ずつ
  const questions = (['GK01', 'GK02', 'GK03'] as const).flatMap((s) => [...range(s, 1, 10), ...range(s, 31, 40)]);
  const q = (id: string) => byId(questions, id);
  /** 分野の問題に、先頭から correct の並びのとおり1回ずつ答える */
  const answerIn = (subject: SubjectCode, first: number, results: readonly boolean[]) =>
    results.flatMap((c, i) => answers(q(`${subject}-${String(first + i).padStart(4, '0')}`), c));
  const summary = (list: ReturnType<typeof recommend>) => list.map((r) => `${r.category.subject}:${r.category.major.slice(-1)}:${r.reason.kind}`);

  it('答えていなければ、未回答の多い順（同じなら分野の並び）', () => {
    const records = LearningRecords.from(answerIn('GK01', 1, [true, true]));
    const list = recommend(learningStats(questions, records), RULES);
    expect(summary(list)).toEqual(['GK01:B:unanswered', 'GK02:A:unanswered', 'GK02:B:unanswered']);
    expect(list[0]!.reason).toEqual({ kind: 'unanswered', count: 10 });
  });

  it('回答済みが5問以上で正答率が7割より低い分野を先に（正答率の低い順）。4問以下・7割以上は正答率では選ばない', () => {
    const records = LearningRecords.from([
      ...answerIn('GK01', 1, [true, false, false, true, true]), // 5問・60%
      ...answerIn('GK02', 31, [false, false, true, true, false, true]), // 6問・50%
      ...answerIn('GK03', 1, [false, false, false, false]), // 4問・0%（少ないので正答率では選ばない）
      ...answerIn('GK03', 31, [true, true, true, true, true, true, true, false, false, false]), // 10問・70%（苦手に入らない）
    ]);
    const list = recommend(learningStats(questions, records), RULES);
    // 3つ目は未回答の多い分野（GK01 の大分類B・10問）
    expect(summary(list)).toEqual(['GK02:B:low-accuracy', 'GK01:A:low-accuracy', 'GK01:B:unanswered']);
    expect(list[0]!.reason).toEqual({ kind: 'low-accuracy', accuracy: 0.5, answeredCount: 6 });
  });

  it('正答率が同じなら回答済みの多い順', () => {
    const records = LearningRecords.from([
      ...answerIn('GK01', 1, [true, false, false, true, true]), // 5問・60%
      ...answerIn('GK02', 1, [true, false, false, true, true, true, false, false, true, true]), // 10問・60%
    ]);
    expect(summary(recommend(learningStats(questions, records), RULES)).slice(0, 2)).toEqual(['GK02:A:low-accuracy', 'GK01:A:low-accuracy']);
  });

  it('苦手が足りなければ未回答の多い分野、それも無ければ間違いノートの多い分野で埋める（同じ分野は1回だけ）', () => {
    // 全問に答え、GK01 の大分類A だけ 50%、GK02 の大分類B は 80%（2問が間違いノート）、GK03 の大分類A は 90%（1問）
    const all = (['GK01', 'GK02', 'GK03'] as const).flatMap((s) => [...answerIn(s, 1, Array(10).fill(true)), ...answerIn(s, 31, Array(10).fill(true))]);
    const records = LearningRecords.from([
      ...all,
      ...answerIn('GK01', 1, [false, false, false, false, false]),
      ...answerIn('GK02', 31, [false, false]),
      ...answerIn('GK03', 1, [false]),
    ]);
    const list = recommend(learningStats(questions, records), RULES);
    expect(summary(list)).toEqual(['GK01:A:low-accuracy', 'GK02:B:mistakes', 'GK03:A:mistakes']);
    expect(list[1]!.reason).toEqual({ kind: 'mistakes', count: 2 });
  });

  it('初めての回答の正答率が5割より低い分野は、解き直して正答率が上がっていても、未回答の多い分野より先に（低い順。PR 33）', () => {
    const records = LearningRecords.from([
      ...answerIn('GK01', 1, [false, false, false, true, true]), // 初回 40% → 今 100%
      ...answerIn('GK01', 1, [true, true, true]),
      ...answerIn('GK02', 1, [false, false, false, false, true]), // 初回 20% → 今 80%
      ...answerIn('GK02', 1, [true, true, true]),
      ...answerIn('GK03', 1, [false, false, false, true, true, true]), // 初回 50%（入らない）→ 今 100%
      ...answerIn('GK03', 1, [true, true, true]),
      ...answerIn('GK03', 31, [false, false, false, false]), // 4問（少ないので入らない）→ 今 100%
      ...answerIn('GK03', 31, [true, true, true, true]),
    ]);
    const list = recommend(learningStats(questions, records), RULES);
    expect(summary(list)).toEqual(['GK02:A:low-first-accuracy', 'GK01:A:low-first-accuracy', 'GK01:B:unanswered']);
    expect(list[0]!.reason).toEqual({ kind: 'low-first-accuracy', firstAccuracy: 0.2, accuracy: 0.8, rest: 'unanswered', count: 5 });
    expect(list[0]!.criteria).toMatchObject({ categories: [{ subject: 'GK02', major: '架空の大分類A' }], status: 'unanswered', order: 'sequential', limit: 10 });
  });

  it('初めての回答の正答率が低くても、今の正答率も低ければ苦手として1回だけ。全問答えたら間違いノートから出し、それも無ければ出さない（PR 33）', () => {
    const only = range('GK01', 1, 10);
    const first = answerIn('GK01', 1, [...Array(6).fill(false), ...Array(4).fill(true)]);
    const list = (answersOfAll: readonly Answer[]) => recommend(learningStats(only, LearningRecords.from(answersOfAll)), RULES);
    expect(summary(list(first))).toEqual(['GK01:A:low-accuracy']);

    const once = [...first, ...answerIn('GK01', 1, Array(6).fill(true))]; // 1回ずつ解き直した（まだ間違いノートにある）
    const [again] = list(once);
    expect(again!.reason).toEqual({ kind: 'low-first-accuracy', firstAccuracy: 0.4, accuracy: 1, rest: 'mistakes', count: 6 });
    expect(again!.criteria).toMatchObject({ status: 'mistakes', order: 'sequential' });

    expect(list([...once, ...answerIn('GK01', 1, Array(6).fill(true))])).toEqual([]); // 2回続けて正解して卒業
  });

  it('提案の数は maxRecommendations まで。何も無ければ空', () => {
    const records = LearningRecords.from([]);
    expect(recommend(learningStats(questions, records), { ...RULES, maxRecommendations: 1 })).toHaveLength(1);
    const allCorrect = LearningRecords.from(
      (['GK01', 'GK02', 'GK03'] as const).flatMap((s) => [...answerIn(s, 1, Array(10).fill(true)), ...answerIn(s, 31, Array(10).fill(true))]),
    );
    expect(recommend(learningStats(questions, allCorrect), RULES)).toEqual([]);
  });

  it('始める条件: 苦手はその分野をシャッフル、未回答は順番どおり、間違いノートは順番どおり。どれも quizLimit 問', () => {
    const records = LearningRecords.from([
      ...answerIn('GK01', 1, [false, false, false, false, false, true, true, true, true, true]), // 50%・未回答なし
      ...answerIn('GK02', 1, Array(10).fill(true)),
      ...answerIn('GK02', 31, Array(10).fill(true)),
      ...answerIn('GK03', 1, Array(10).fill(true)),
      ...answerIn('GK03', 31, [...Array(9).fill(true), false]), // 90%・間違いノート1問
    ]);
    const [weak, unanswered, mistakes] = recommend(learningStats(questions, records), RULES);
    expect(weak!.criteria).toEqual({
      subjects: [],
      difficulties: [],
      categories: [{ subject: 'GK01', major: '架空の大分類A' }],
      status: 'all',
      order: 'shuffled',
      limit: 10,
      source: 'all',
    });
    expect(unanswered!.criteria).toMatchObject({ categories: [{ subject: 'GK01', major: '架空の大分類B' }], status: 'unanswered', order: 'sequential', limit: 10 });
    expect(mistakes!.criteria).toMatchObject({ categories: [{ subject: 'GK03', major: '架空の大分類B' }], status: 'mistakes', order: 'sequential', limit: 10 });
  });

  it('分野の一覧は科目の順、科目の中は大分類が出てきた順', () => {
    const stats = learningStats(questions, LearningRecords.from([]));
    expect(categoriesOf(stats).map((c) => `${c.category.subject}:${c.category.major.slice(-1)}`)).toEqual([
      'GK01:A',
      'GK01:B',
      'GK02:A',
      'GK02:B',
      'GK03:A',
      'GK03:B',
    ]);
  });
});
