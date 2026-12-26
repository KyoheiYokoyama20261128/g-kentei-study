import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { subjectLookup, type MockExam, type MockExamOutcome } from '../../domain/exam/MockExam';
import type { ChoiceKey } from '../../domain/question/ChoiceKey';
import type { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import type { Question } from '../../domain/question/Question';
import type { QuestionId } from '../../domain/question/QuestionId';
import { AnswerVerdict } from '../components/AnswerVerdict';
import { BottomActionBar } from '../components/BottomActionBar';
import { SegmentedControl } from '../components/Chips';
import { ExplanationList } from '../components/ExplanationList';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { QuestionMeta } from '../components/QuestionMeta';
import { ProgressBar } from '../components/ProgressBar';
import { StatusMessage } from '../components/StatusMessage';
import {
  dateTimeText,
  examBreakdownText,
  examScoreText,
  examTimeText,
  OUTCOME_MARKS,
  presetLabel,
  subjectScoreText,
} from '../format/mockExam';
import { difficultyName } from '../format/quiz';
import { useLoad } from '../hooks/useLoad';
import { FORWARD } from '../navigation';
import { useServices } from '../ServiceContext';

interface ResultData {
  readonly exam: MockExam | null;
  readonly questions: ReadonlyMap<QuestionId, Question>;
}

type Filter = 'all' | 'missed';

/**
 * S11 模試の結果（design.md 5.3）。得点・未回答・使った時間・科目ごとの得点と、全問の正誤と解説（開いた問題だけ描く。
 * 解説の並びは演習と同じ）。「間違い・未回答」だけにも絞れる
 */
export function MockExamResultPage() {
  const { id = '' } = useParams();
  // ID が変わったら作り直す（前の ID の内容を出さない）
  return <MockExamResult key={id} id={id} />;
}

function MockExamResult({ id }: { id: string }) {
  const { mockExam } = useServices();
  const state = useLoad<ResultData>(
    async () => {
      const exam = await mockExam.exam(id);
      const questions = exam === null ? new Map<QuestionId, Question>() : await mockExam.questionsOf(exam.questionIds);
      return { exam, questions };
    },
    (listener) => mockExam.subscribe(listener),
    [mockExam, id],
  );
  const [filter, setFilter] = useState<Filter>('all');

  const header = <PageHeader title="模試の結果" back={{ parent: '/exam', label: '模試' }} />;
  if (state.status !== 'ready') {
    return (
      <div className="page">
        {header}
        <main className="page__content">{state.status === 'error' ? <LoadError error={state.error} /> : <div aria-busy="true" />}</main>
      </div>
    );
  }
  const { exam, questions } = state.data;
  if (exam === null || !exam.isFinished()) {
    return (
      <div className="page">
        {header}
        <main className="page__content">
          <StatusMessage>
            <p>{exam === null ? 'この模試の結果は見つかりません。' : 'まだ終わっていない模試です。'}</p>
            <Link to={exam === null ? '/exam' : '/exam/run'} replace className="button button--primary">
              {exam === null ? '模試へ' : '続きから'}
            </Link>
          </StatusMessage>
        </main>
      </div>
    );
  }

  const result = exam.result(subjectLookup(questions));
  const outcomes = exam.outcomes!;
  const missed = result.wrong + result.unanswered;
  const indexes = exam.questionIds.flatMap((_, i) => (filter === 'all' || outcomes[i] !== 'correct' ? [i] : []));
  return (
    <div className="page page--with-bar">
      {header}
      <main className="page__content">
        <section className="result-summary" aria-label="結果">
          <p className="result-summary__note">
            {dateTimeText(exam.finishedAt!)}・{presetLabel(exam.preset)}
          </p>
          <p className="result-summary__score">{examScoreText(result)}</p>
          <p className="result-summary__skipped">{examBreakdownText(result)}</p>
          <p className="result-summary__skipped">{examTimeText(result, exam.preset)}</p>
        </section>
        {result.bySubject.length > 0 && (
          <section className="section" aria-labelledby="exam-subjects-title">
            <h2 id="exam-subjects-title" className="section__title">
              科目ごと
            </h2>
            <ul className="card exam-subjects">
              {result.bySubject.map((score) => {
                const row = subjectScoreText(score);
                return (
                  <li key={score.subject} className="exam-subjects__row">
                    <span className="exam-subjects__name">
                      <span className="subject-card__code">{score.subject}</span> {row.name}
                    </span>
                    <span className="exam-subjects__score">{row.score}</span>
                    <ProgressBar value={score.correct} max={score.total} />
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <section className="section" aria-labelledby="exam-review-title">
          <h2 id="exam-review-title" className="section__title">
            問題ごと（開くと正解と解説）
          </h2>
          <SegmentedControl
            legend="出す問題"
            name="exam-review-filter"
            options={[
              { value: 'all', label: 'すべて', detail: `${result.total}問` },
              { value: 'missed', label: '間違い・未回答', detail: `${missed}問` },
            ]}
            value={filter}
            onChange={setFilter}
          />
          {indexes.length === 0 ? (
            <p className="history__empty">間違えた問題・未回答の問題はありません。</p>
          ) : (
            <ol className="exam-review">
              {indexes.map((i) => {
                const questionId = exam.questionIds[i]!;
                return (
                  <li key={questionId}>
                    <ReviewItem
                      index={i}
                      questionId={questionId}
                      question={questions.get(questionId)}
                      outcome={outcomes[i]!}
                      selection={exam.selections[i] ?? null}
                      flagged={exam.flagged[i] === true}
                      order={exam.choiceOrders[i]!}
                    />
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </main>
      <BottomActionBar>
        <Link to="/" replace className="button button--secondary">
          ホームへ
        </Link>
        <Link to="/exam" replace className="button button--primary">
          模試へ
        </Link>
      </BottomActionBar>
    </div>
  );
}

/** 1問の正誤（たたんだ行）と、開いたときの問題・正解・解説（開くまでは描かない） */
function ReviewItem({
  index,
  questionId,
  question,
  outcome,
  selection,
  flagged,
  order,
}: {
  index: number;
  questionId: QuestionId;
  question: Question | undefined;
  outcome: MockExamOutcome;
  selection: ChoiceKey | null;
  flagged: boolean;
  order: ChoiceOrder;
}) {
  const [open, setOpen] = useState(false);
  const mark = OUTCOME_MARKS[outcome];
  // 採点のときに未回答だった（問題が見つからなかった）ものは、選んだ肢があっても未回答として出す
  const chosen = outcome === 'unanswered' ? null : selection;
  return (
    <details className={`exam-review__item exam-review__item--${outcome}`} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="exam-review__summary">
        <span className="result-row__mark" aria-hidden="true">
          {mark.symbol}
        </span>
        <span className="result-row__text">
          <span className="result-row__id">
            {index + 1}. {questionId}
            {flagged && <span className="exam-review__flag"> ⚑ 見直す</span>}
          </span>
          <span className="result-row__meta">
            {question === undefined ? '見つかりません（教材を削除した科目）' : `${question.majorCategory}・${difficultyName(question.difficulty)}`}
          </span>
        </span>
        <span className="result-row__status">{mark.text}</span>
      </summary>
      {open && question !== undefined && <ReviewBody question={question} chosen={chosen} order={order} />}
      {open && question === undefined && <p className="exam-review__body">この問題は見つかりません（教材を削除した科目の問題です）。</p>}
    </details>
  );
}

function ReviewBody({ question, chosen, order }: { question: Question; chosen: ChoiceKey | null; order: ChoiceOrder }) {
  const correctLabel = order.labelOf(question.correctKey);
  return (
    <div className="exam-review__body quiz">
      <QuestionMeta question={question} />
      <p className="quiz__stem">{question.stem}</p>
      <ol className="choice-list" aria-label="選択肢">
        {order.keys.map((key) => {
          const correct = key === question.correctKey;
          const mine = key === chosen;
          const kind = correct ? 'correct' : mine ? 'chosen-wrong' : 'none';
          const badge = correct ? (mine ? '○ 正解・あなたの回答' : '○ 正解') : mine ? '✗ あなたの回答' : null;
          return (
            <li key={key} className={`choice choice--static choice--${kind}`}>
              <span className="choice__label">{order.labelOf(key)}</span>
              <span className="choice__body">
                {badge !== null && <span className="choice__badge">{badge}</span>}
                <span className="choice__text">{question.choice(key).text}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {chosen === null ? (
        <div role="status" className="verdict verdict--unanswered">
          <span className="verdict__mark" aria-hidden="true">
            −
          </span>
          <span className="verdict__title">未回答</span>
          <span className="verdict__detail">正解は {correctLabel}</span>
        </div>
      ) : (
        <AnswerVerdict isCorrect={question.isCorrect(chosen)} correctLabel={correctLabel} />
      )}
      <ExplanationList question={question} blocks={question.explanationsInReadingOrder(chosen ?? question.correctKey, order)} order={order} syllabusNote={question.syllabusNote} reference={question.reference} headingLevel={3} />
      <Link to={`/questions/${question.id}`} state={FORWARD} className="text-button exam-review__detail">
        問題の詳細・回答の履歴 ›
      </Link>
    </div>
  );
}
