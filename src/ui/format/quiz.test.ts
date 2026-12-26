import { describe, expect, it } from 'vitest';
import { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { testCriteria } from '../../testing/quizSessions';
import {
  answerHistoryText,
  repeatedChoiceNote,
  repeatedMistakeText,
  sameMinorLabel,
  sameMinorText,
  criteriaText,
  elapsedText,
  explanationHeading,
  matchingText,
  percentText,
  plannedCount,
  questionCountLabel,
  positionText,
  questionMetaText,
  quizProgress,
  quizTitle,
  resultSummary,
  retryLabel,
  sessionTitle,
  sourceLabelText,
  timeUpText,
  verdict,
} from './quiz';

describe('criteriaText / sessionTitle', () => {
  it('科目・難易度・対象・順番を短く', () => {
    expect(criteriaText(testCriteria())).toBe('全科目');
    expect(criteriaText(testCriteria({ subjects: ['GK02'], status: 'unanswered', order: 'shuffled' }))).toBe('機械学習・未回答・シャッフル');
    expect(criteriaText(testCriteria({ source: 'added', status: 'unanswered' }))).toBe('全科目・追加だけ・未回答');
    expect(criteriaText(testCriteria({ subjects: ['GK02'], source: 'textbook' }))).toBe('機械学習・教材だけ');
    expect(criteriaText(testCriteria({ subjects: ['GK01', 'GK06'], difficulties: ['basic', 'advanced'] }))).toBe('基礎・歴史・法規・倫理・基礎・応用');
    expect(criteriaText(testCriteria({ subjects: ['GK01', 'GK02', 'GK03'] }))).toBe('3科目');
    expect(criteriaText(testCriteria({ status: 'mistakes' }))).toBe('全科目・間違いノート');
    expect(criteriaText(testCriteria({ subjects: ['GK03'], status: 'bookmarked' }))).toBe('DL基礎・ブックマーク');
    expect(criteriaText(testCriteria({ status: 'due' }))).toBe('全科目・復習の日');
    expect(criteriaText(testCriteria({ status: 'today', limit: 15 }))).toBe('今日のメニュー');
    expect(criteriaText(testCriteria({ status: 'short', limit: 30 }))).toBe('5分だけ解く');
    expect(criteriaText(testCriteria({ status: 'search', limit: 3 }))).toBe('検索した問題');
  });

  it('学習診断から始めた演習は分野（科目の短い名前・大分類）。2つ以上なら分野の数', () => {
    const one = testCriteria({ categories: [{ subject: 'GK03', major: '架空の大分類B' }], status: 'unanswered' });
    expect(criteriaText(one)).toBe('DL基礎・架空の大分類B・未回答');
    expect(sameMinorText('架空の小分類B-2', 4)).toBe('この問題の小分類「架空の小分類B-2」には 4問あります（この問題を含む）。番号の順にまとめて解けます。');
    expect(sameMinorLabel(4)).toBe('同じ小分類の4問を解く');
    // 問題の詳細から始めた同じ小分類（PR 25）は小分類の名前
    expect(criteriaText(testCriteria({ categories: [{ subject: 'GK03', major: '架空の大分類B', minor: '架空の小分類B-2' }] }))).toBe('DL基礎・架空の小分類B-2');
    const two = testCriteria({
      categories: [
        { subject: 'GK03', major: '架空の大分類B' },
        { subject: 'GK05', major: '架空の大分類C' },
      ],
      order: 'shuffled',
    });
    expect(criteriaText(two)).toBe('2分野・シャッフル');
  });

  it('やり直しの演習は何のやり直しか', () => {
    const criteria = testCriteria({ subjects: ['GK02'] });
    expect(sessionTitle({ criteria, retryOf: null })).toBe('機械学習');
    expect(sessionTitle({ criteria, retryOf: { sessionId: 's', which: 'wrong' } })).toBe('間違えた問題をもう一度');
    expect(sessionTitle({ criteria, retryOf: { sessionId: 's', which: 'skipped' } })).toBe('とばした問題');
  });

  it('やり直しのボタンは数を入れて短く', () => {
    expect(retryLabel('wrong', 3)).toBe('間違えた3問をもう一度');
    expect(retryLabel('skipped', 12)).toBe('とばした12問を解く');
  });
});

describe('演習の表示', () => {
  const question = fictionalQuestionModel('GK02', 4); // 番号 4 は標準・正答は c

  it('進み具合・問題の上の行', () => {
    expect(positionText({ position: 11, questionIds: Array.from({ length: 30 }) as never, timeBox: null })).toBe('12 / 30問目');
    expect(questionMetaText(question)).toBe(`GK02・${question.majorCategory}・標準`);
  });

  it('時間で区切る演習は、用意した数の代わりに残りの時間を分で出す（PR 31）', () => {
    const plain = { position: 11, questionIds: Array.from({ length: 30 }) as never, timeBox: null };
    expect(quizTitle(plain)).toBe('12 / 30');
    expect(quizProgress(plain, false)).toEqual({ value: 11, max: 30 });
    expect(quizProgress(plain, true)).toEqual({ value: 12, max: 30 });
    const boxed = (spentMs: number) => ({ ...plain, position: 2, timeBox: { limitMs: 300_000, spentMs } });
    expect(quizTitle(boxed(0))).toBe('3問目・あと約5分');
    expect(positionText(boxed(60_001))).toBe('3問目・あと約4分');
    expect(positionText(boxed(299_000))).toBe('3問目・あと約1分');
    expect(positionText(boxed(300_000))).toBe('3問目・時間になりました');
    expect(quizProgress(boxed(60_000), true)).toEqual({ value: 60_000, max: 300_000 });
    expect(timeUpText({ limitMs: 300_000, spentMs: 310_000 })).toBe('5分たちました。おつかれさまでした');
  });

  it('採点の結果は記号と文字（読み上げの文も）', () => {
    expect(verdict(true, 'ウ')).toEqual({ mark: '○', title: '正解', detail: '', spoken: '正解' });
    expect(verdict(false, 'ウ')).toEqual({ mark: '✗', title: '不正解', detail: '正解は ウ', spoken: '不正解。正解はウ' });
  });

  it('解説の見出しは表示の記号で、シャッフルしたら教材の記号を添える', () => {
    const order = ChoiceOrder.parse('cabd'); // 表示のア＝教材のウ（正解）
    const blocks = question.explanationsInReadingOrder('a', order);
    expect(blocks.map((b) => explanationHeading(b, order))).toEqual(['イ（あなたの回答）の解説', 'ア（正解）の解説', '総合解説', 'ウの解説', 'エの解説']);
    expect(explanationHeading(question.explanationsInReadingOrder('c', order)[0]!, order)).toBe('ア（正解）の解説');
    expect(sourceLabelText('c', order)).toBe('教材ではウ');
    expect(sourceLabelText('c', ChoiceOrder.identity())).toBeNull();
  });
});

describe('結果・履歴', () => {
  it('結果の要約（割合は四捨五入、とばした問題が無ければ出さない）', () => {
    expect(resultSummary({ total: 30, answered: 28, correct: 24, skipped: 2 })).toEqual({ score: '30問中 24問 正解（80%）', skipped: 'とばした 2問' });
    expect(resultSummary({ total: 3, answered: 3, correct: 2, skipped: 0 })).toEqual({ score: '3問中 2問 正解（67%）', skipped: null });
    expect(percentText(0, 0)).toBe('—');
  });

  it('所要時間', () => {
    expect(elapsedText(41_250)).toBe('41秒');
    expect(elapsedText(65_000)).toBe('1分05秒');
    expect(elapsedText(600_000)).toBe('10分00秒');
  });

  it('回答の履歴は端末の日時と、選んだ肢の教材の記号', () => {
    const question = fictionalQuestionModel('GK02', 4);
    const answer = answerTo(question, { at: '2026-12-17T11:03:00.000Z', chosenKey: 'b', elapsedMs: 41_000 });
    expect(answerHistoryText(answer)).toEqual({ when: '12/17 20:03', mark: '✗', result: '不正解', detail: 'イを選択・41秒' });
  });

  it('同じ誤りの文（演習は表示の記号、問題の詳細は教材の記号。PR 22）', () => {
    expect(repeatedChoiceNote('ウ', 2)).toBe('前にもこの肢（ウ）を選んで間違えています（2回目）。思い込みがないか、解説を確かめてください。');
    expect(repeatedMistakeText({ key: 'b', count: 3 })).toBe('イを3回選んで間違えています');
  });

  it('「自信なし」の印を付けた回答は、結果に添える', () => {
    const question = fictionalQuestionModel('GK02', 4);
    const answer = answerTo(question, { at: '2026-12-17T11:03:00.000Z', correct: true });
    expect(answerHistoryText(answer, true)).toMatchObject({ mark: '○', result: '正解（自信なし）' });
    expect(answerHistoryText(answer, false).result).toBe('正解');
  });
});

describe('出題条件', () => {
  it('出す問題の数は、該当の数と問題数の小さいほう（null はすべて）', () => {
    expect(plannedCount(128, 10)).toBe(10);
    expect(plannedCount(8, 10)).toBe(8);
    expect(plannedCount(128, null)).toBe(128);
  });

  it('「該当 n問」と、そのうち何問を出すか', () => {
    expect(matchingText(128, 10)).toBe('該当 128問（このうち 10問を出します）');
    expect(matchingText(8, 10)).toBe('該当 8問（すべて出します）');
    expect(matchingText(10, 10)).toBe('該当 10問（すべて出します）');
    expect(matchingText(45, null)).toBe('該当 45問（すべて出します）');
    expect(matchingText(0, 10)).toBe('該当 0問');
  });

  it('問題数のチップ', () => {
    expect(questionCountLabel(20)).toBe('20問');
    expect(questionCountLabel(null)).toBe('すべて');
  });
});
