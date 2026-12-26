import { useEffect, useRef, useState, type Ref } from 'react';
import { Link, useNavigate } from 'react-router';
import type { ChoiceKey } from '../../domain/question/ChoiceKey';
import type { Question } from '../../domain/question/Question';
import type { QuizSession } from '../../domain/quiz/QuizSession';
import { AnswerVerdict } from '../components/AnswerVerdict';
import { BottomActionBar } from '../components/BottomActionBar';
import { ChoiceButton, type ChoiceMark } from '../components/ChoiceButton';
import { ExplanationList } from '../components/ExplanationList';
import { CloseIcon } from '../components/icons';
import { LoadError } from '../components/LoadError';
import { BookmarkButton } from '../components/BookmarkButton';
import { PageHeader } from '../components/PageHeader';
import { QuestionMeta } from '../components/QuestionMeta';
import { ProgressBar } from '../components/ProgressBar';
import { RepeatedChoiceNote } from '../components/RepeatedChoiceNote';
import { StatusMessage } from '../components/StatusMessage';
import { UnsureButton } from '../components/UnsureButton';
import { errorMessage } from '../format/errorMessage';
import { quizProgress, quizTitle, sourceLabelText } from '../format/quiz';
import { useActiveQuiz } from '../hooks/useActiveQuiz';
import { useElapsed } from '../hooks/useElapsed';
import { useGoBack } from '../navigation';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/**
 * S3 演習（design.md 5.3）。1つの画面の中で問題を切り替える（いまの問題はセッションにあり、URL には入れない）。
 * タップで即採点して解説を出し、［次へ］はいつでも押せる。答える前の下のボタンは［とばす］（記録しない）。
 * 下のバーの［自信なし］は答える前にも後にも押せる（答える前に押したら回答と一緒に保存する。PR 20）。
 * 間違えたときは、次へ進む前だけ［押し間違えたので答え直す］で答える前に戻せる（PR 32）。
 * 最後の問題を終えたら（「5分だけ解く」は時間が来た後の［次へ］で。PR 31）結果の画面へ。×でいつでもホームに戻る（答えた分も位置も保存済み）
 */
export function QuizPage() {
  const { state, run } = useActiveQuiz();
  const navigate = useNavigate();
  const close = useGoBack('/');
  const [pending, setPending] = useState(false);
  /** 失敗した操作と、そのときの位置（位置が変わったら出さない） */
  const [failure, setFailure] = useState<{ at: string | null; error: unknown } | null>(null);
  /** 答えた直後の位置（結果の行へフォーカスを移す） */
  const [answeredAt, setAnsweredAt] = useState<string | null>(null);
  /** 答える前に押した［自信なし］と、そのときの位置（位置が変わったら押していないことにする） */
  const [unsureDraft, setUnsureDraft] = useState<{ at: string | null; value: boolean }>({ at: null, value: false });
  /** 最初に選ぶまでの所要時間と、そのときの位置（取り消して答え直すときに使う。解説を見ていた時間を入れないため。PR 32） */
  const [firstChoice, setFirstChoice] = useState<{ at: string | null; ms: number } | null>(null);
  const verdictRef = useRef<HTMLDivElement>(null);
  const choicesRef = useRef<HTMLOListElement>(null);

  const view = state.status === 'ready' ? state.data : null;
  const session = view !== null && !view.session.isFinished() ? view.session : null;
  const positionKey = session === null ? null : `${session.id}:${session.position}`;
  const elapsed = useElapsed(positionKey);

  // 次の問題に変わったら、問題の先頭（画面の一番上）を出す
  useEffect(() => {
    if (positionKey !== null) window.scrollTo(0, 0);
  }, [positionKey]);

  // 答えた直後は、結果の行が見えるように少しだけ送り、読み上げのフォーカスを移す
  const justAnswered = answeredAt !== null && answeredAt === positionKey;
  useEffect(() => {
    if (!justAnswered) return;
    const element = verdictRef.current;
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
  }, [justAnswered]);

  const act = async (action: Parameters<typeof run>[0]): Promise<QuizSession | null> => {
    if (pending) return null;
    setPending(true);
    setFailure(null);
    try {
      const updated = await run(action);
      if (updated.isFinished()) void navigate(`/quiz/result/${updated.id}`, { replace: true });
      return updated;
    } catch (error) {
      setFailure({ at: positionKey, error });
      return null;
    } finally {
      setPending(false);
    }
  };

  const draft = unsureDraft.at !== null && unsureDraft.at === positionKey && unsureDraft.value;
  const choose = async (key: ChoiceKey) => {
    if (session === null) return;
    const at = positionKey;
    const ms = firstChoice !== null && firstChoice.at === at ? firstChoice.ms : elapsed();
    if ((await act((quiz) => quiz.answer(session.id, key, ms, draft))) === null) return;
    setAnsweredAt(at);
    setFirstChoice({ at, ms });
  };
  const retract = async () => {
    if (session === null || (await act((quiz) => quiz.retract(session.id))) === null) return;
    setAnsweredAt(null);
    // 押したボタンは消えるので、選択肢へフォーカスを移す
    choicesRef.current?.focus({ preventScroll: true });
    choicesRef.current?.scrollIntoView({ behavior: 'auto', block: 'nearest' });
  };
  const error = failure !== null && failure.at === positionKey ? failure.error : null;

  const header = (
    <PageHeader
      title={session === null ? '演習' : quizTitle(session)}
      leading={
        <button type="button" className="header-button header-button--icon" onClick={close} aria-label="演習を中断してホームへ">
          <CloseIcon />
        </button>
      }
      action={view?.question != null && <BookmarkButton key={view.question.id} questionId={view.question.id} />}
    />
  );

  if (state.status === 'loading' || (view !== null && view.session.isFinished())) {
    return (
      <div className="page">
        {header}
        <main className="page__content" aria-busy="true" />
      </div>
    );
  }
  if (state.status === 'error') {
    return (
      <div className="page">
        {header}
        <main className="page__content">
          <LoadError error={state.error} />
        </main>
      </div>
    );
  }
  if (session === null) {
    return (
      <div className="page">
        {header}
        <main className="page__content">
          <StatusMessage>
            <p>途中の演習はありません。</p>
            <Link to="/" replace className="button button--primary">
              ホームへ
            </Link>
          </StatusMessage>
        </main>
      </div>
    );
  }

  const result = session.currentResult();
  const answered = result?.kind === 'answered';
  const question = view!.question;
  const nextLabel = session.isLast() || session.isTimeUp() ? '結果を見る' : '次へ';

  return (
    <div className="page page--with-bar">
      {header}
      <ProgressBar {...quizProgress(session, answered)} />
      <main className="page__content quiz">
        {question === null ? (
          <StatusMessage>
            <p>この問題は見つかりません（教材を削除した科目の問題です）。とばして次へ進めます。</p>
          </StatusMessage>
        ) : (
          <QuestionBody
            // 問題ごとに作り直す（前の問題の選択肢のボタンを次の問題に使い回さない）
            key={positionKey}
            question={question}
            session={session}
            chosenKey={answered ? result.chosenKey : null}
            pending={pending}
            onChoose={(key) => void choose(key)}
            onRetract={() => void retract()}
            verdictRef={verdictRef}
            choicesRef={choicesRef}
          />
        )}
        {error !== null && (
          <p className="form-error form-error--block" role="alert">
            {errorMessage(error)}
          </p>
        )}
      </main>
      <BottomActionBar>
        {question !== null && (
          <UnsureButton
            // 回答ごとに作り直す（答える前 → 答えた後、次の問題で前の値を出さない）
            key={answered ? result.answerId : `draft:${positionKey}`}
            target={answered ? { answerId: result.answerId, questionId: question.id } : null}
            draft={draft}
            onDraftChange={(value) => setUnsureDraft({ at: positionKey, value })}
            disabled={pending}
            onError={(e) => setFailure({ at: positionKey, error: e })}
          />
        )}
        {answered ? (
          <button type="button" className="button button--primary bottom-bar__main" disabled={pending} onClick={() => void act((quiz) => quiz.next(session.id))}>
            {nextLabel}
          </button>
        ) : (
          <button
            type="button"
            className="button button--secondary bottom-bar__main"
            disabled={pending}
            onClick={() => void act((quiz) => quiz.skip(session.id))}
          >
            とばす
          </button>
        )}
      </BottomActionBar>
    </div>
  );
}

function QuestionBody({
  question,
  session,
  chosenKey,
  pending,
  onChoose,
  onRetract,
  verdictRef,
  choicesRef,
}: {
  question: Question;
  session: QuizSession;
  chosenKey: ChoiceKey | null;
  pending: boolean;
  onChoose: (key: ChoiceKey) => void;
  onRetract: () => void;
  verdictRef: Ref<HTMLDivElement>;
  choicesRef: Ref<HTMLOListElement>;
}) {
  const order = session.currentOrder();
  const answered = chosenKey !== null;
  const markOf = (key: ChoiceKey): ChoiceMark => {
    if (!answered) return 'none';
    if (key === question.correctKey) return 'correct';
    return key === chosenKey ? 'chosen-wrong' : 'none';
  };
  return (
    <>
      <QuestionMeta question={question} />
      <p className="quiz__stem">{question.stem}</p>
      <ol ref={choicesRef} tabIndex={-1} className="choice-list" aria-label="選択肢">
        {order.keys.map((key) => (
          <li key={key}>
            <ChoiceButton
              label={order.labelOf(key)}
              text={question.choice(key).text}
              mark={markOf(key)}
              sourceLabel={sourceLabelText(key, order)}
              answered={answered}
              disabled={pending}
              onChoose={() => onChoose(key)}
            />
          </li>
        ))}
      </ol>
      {answered && (
        <>
          <AnswerVerdict ref={verdictRef} isCorrect={question.isCorrect(chosenKey)} correctLabel={order.labelOf(question.correctKey)} />
          {!question.isCorrect(chosenKey) && (
            <button type="button" className="text-button quiz__retract" disabled={pending} onClick={onRetract}>
              押し間違えたので答え直す
            </button>
          )}
          {!question.isCorrect(chosenKey) && <RepeatedChoiceNote questionId={question.id} chosenKey={chosenKey} label={order.labelOf(chosenKey)} />}
          <ExplanationList question={question} blocks={question.explanationsInReadingOrder(chosenKey, order)} order={order} syllabusNote={question.syllabusNote} reference={question.reference} headingLevel={2} />
        </>
      )}
    </>
  );
}
