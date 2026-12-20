import { useParams } from 'react-router';
import { CHOICE_KEYS, labelOfChoiceKey } from '../../domain/question/ChoiceKey';
import { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import type { Question } from '../../domain/question/Question';
import { QuestionId } from '../../domain/question/QuestionId';
import type { LearningRecord } from '../../domain/learning/LearningRecord';
import { minorCategoryCriteria } from '../../domain/quiz/QuizCriteria';
import { ExplanationList } from '../components/ExplanationList';
import { LoadError } from '../components/LoadError';
import { BookmarkButton } from '../components/BookmarkButton';
import { PageHeader } from '../components/PageHeader';
import { QuestionMeta } from '../components/QuestionMeta';
import { StartQuizConfirm } from '../components/StartQuizConfirm';
import { StatusMessage } from '../components/StatusMessage';
import { errorMessage } from '../format/errorMessage';
import { answerHistoryText, REPEATED_MISTAKE_LABEL, repeatedMistakeText, sameMinorLabel, sameMinorText } from '../format/quiz';
import { useLoad } from '../hooks/useLoad';
import { useStartQuiz } from '../hooks/useStartQuiz';
import { useServices } from '../ServiceContext';

interface DetailData {
  readonly question: Question | null;
  readonly record: LearningRecord | null;
  /** 同じ小分類の問題の数（この問題を含む。PR 25） */
  readonly sameMinorCount: number;
}

const IDENTITY = ChoiceOrder.identity();

/**
 * S5 問題の詳細（design.md 5.3。読むだけ）。問題・正解・解説（正解の肢 → 総合解説 → 残りの肢）・自分の回答の履歴。
 * 選択肢は教材の順と記号で出す。結果の画面から開く（第2段階で間違いノートからも）
 */
export function QuestionDetailPage() {
  const { id = '' } = useParams();
  // ID が変わったら作り直す（前の ID の内容を出さない）
  return <QuestionDetailScreen key={id} id={id} />;
}

function QuestionDetailScreen({ id }: { id: string }) {
  const { quiz, learning } = useServices();
  const state = useLoad<DetailData>(
    async () => {
      if (!QuestionId.isValid(id)) return { question: null, record: null, sameMinorCount: 0 };
      const [question, record] = await Promise.all([quiz.questionOf(id), learning.recordOf(id)]);
      const sameMinorCount = question === null ? 0 : await quiz.countMatching(minorCategoryCriteria(question));
      return { question, record, sameMinorCount };
    },
    (listener) => learning.subscribe(listener),
    [quiz, learning, id],
  );

  return (
    <div className="page">
      <PageHeader
        title={QuestionId.isValid(id) ? id : '問題'}
        back={{ parent: '/', label: '戻る' }}
        action={QuestionId.isValid(id) && <BookmarkButton key={id} questionId={id} />}
      />
      <main className="page__content quiz">
        {state.status === 'loading' && <div aria-busy="true" />}
        {state.status === 'error' && <LoadError error={state.error} />}
        {state.status === 'ready' && state.data.question === null && (
          <StatusMessage>
            <p>この問題は見つかりません（教材を削除した科目の問題です）。</p>
          </StatusMessage>
        )}
        {state.status === 'ready' && state.data.question !== null && <QuestionDetail question={state.data.question} record={state.data.record} sameMinorCount={state.data.sameMinorCount} />}
      </main>
    </div>
  );
}

function QuestionDetail({ question, record, sameMinorCount }: { question: Question; record: LearningRecord | null; sameMinorCount: number }) {
  const answers = [...(record?.answers ?? [])].reverse();
  const startQuiz = useStartQuiz();
  return (
    <>
      <QuestionMeta question={question} />
      <p className="quiz__stem">{question.stem}</p>
      <ol className="choice-list" aria-label="選択肢">
        {CHOICE_KEYS.map((key) => {
          const correct = key === question.correctKey;
          return (
            <li key={key} className={`choice choice--static${correct ? ' choice--correct' : ''}`}>
              <span className="choice__label">{labelOfChoiceKey(key)}</span>
              <span className="choice__body">
                {correct && (
                  <span className="choice__badge">
                    <span aria-hidden="true">○ </span>正解
                  </span>
                )}
                <span className="choice__text">{question.choice(key).text}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <ExplanationList question={question} blocks={question.explanationsInReadingOrder(question.correctKey, IDENTITY)} order={IDENTITY} syllabusNote={question.syllabusNote} reference={question.reference} headingLevel={2} />
      {sameMinorCount >= 2 && (
        <section className="section" aria-labelledby="same-minor-title">
          <h2 id="same-minor-title" className="section__title">
            同じ小分類
          </h2>
          <div className="card same-minor">
            <p className="same-minor__text">{sameMinorText(question.minorCategory, sameMinorCount)}</p>
            {startQuiz.error !== null && (
              <p className="form-error form-error--block" role="alert">
                {errorMessage(startQuiz.error)}
              </p>
            )}
            <button type="button" className="button button--secondary" disabled={startQuiz.pending} onClick={() => void startQuiz.begin(minorCategoryCriteria(question))}>
              {sameMinorLabel(sameMinorCount)}
            </button>
          </div>
          <StartQuizConfirm {...startQuiz.confirm} />
        </section>
      )}
      <section className="section" aria-labelledby="history-title">
        <h2 id="history-title" className="section__title">
          あなたの回答
        </h2>
        {record?.hasRepeatedMistake() === true && (
          <p className="repeat-note">
            <span className="repeat-note__mark" aria-hidden="true">
              !
            </span>
            <span>{`${REPEATED_MISTAKE_LABEL}: ${record.repeatedMistakes().map(repeatedMistakeText).join('・')}`}</span>
          </p>
        )}
        {answers.length === 0 ? (
          <p className="history__empty">まだ答えていません。</p>
        ) : (
          <ol className="history">
            {answers.map((answer) => {
              const row = answerHistoryText(answer, record?.isUnsure(answer.id) ?? false);
              return (
                <li key={answer.id} className={`history__row history__row--${answer.isCorrect ? 'correct' : 'wrong'}`}>
                  <span className="history__when">{row.when}</span>
                  <span className="history__result">
                    <span aria-hidden="true">{row.mark} </span>
                    {row.result}
                  </span>
                  <span className="history__detail">{row.detail}</span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </>
  );
}
