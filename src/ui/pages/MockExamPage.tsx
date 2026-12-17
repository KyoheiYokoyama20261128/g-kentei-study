import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { MockExam } from '../../domain/exam/MockExam';
import type { ChoiceKey } from '../../domain/question/ChoiceKey';
import type { Question } from '../../domain/question/Question';
import { BottomActionBar } from '../components/BottomActionBar';
import { ChoiceButton } from '../components/ChoiceButton';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CloseIcon } from '../components/icons';
import { LoadError } from '../components/LoadError';
import { MockExamGridSheet } from '../components/MockExamGridSheet';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { StatusMessage } from '../components/StatusMessage';
import { errorMessage } from '../format/errorMessage';
import { finishConfirmMessage, isRemainingLow, remainingText } from '../format/mockExam';
import { questionMetaText } from '../format/quiz';
import { useActiveMockExam } from '../hooks/useActiveMockExam';
import { useElapsed } from '../hooks/useElapsed';
import { useRemainingMs } from '../hooks/useRemainingMs';
import type { NavState } from '../navigation';
import { useGoBack } from '../navigation';

/** 結果の画面へ（「戻る」で準備の画面に置き換える: 結果 → 準備 → ホーム） */
const TO_RESULT: NavState = { replaceWithParent: true };

/**
 * S10 模試（design.md 5.3）。1つの画面の中で問題を切り替える（いまの問題は模試にあり、URL には入れない）。
 * 選ぶだけで採点しない。前後の移動・問題の一覧（D2）・見直すの印。時計は止めない（閉じても進む）ので、
 * 残り時間が 0 になったら（開き直したときに過ぎていたら）その場で終わらせて結果の画面へ。×でいつでもホームに戻る（選んだ答えも位置も保存済み）
 */
export function MockExamPage() {
  const { state, run } = useActiveMockExam();
  const navigate = useNavigate();
  const close = useGoBack('/');
  const [pending, setPending] = useState(false);
  /** 失敗した操作と、そのときの位置（位置が変わったら出さない） */
  const [failure, setFailure] = useState<{ at: string | null; error: unknown } | null>(null);
  const [gridOpen, setGridOpen] = useState(false);
  const [confirmingFinish, setConfirmingFinish] = useState(false);

  const view = state.status === 'ready' ? state.data : null;
  const exam = view !== null && !view.exam.isFinished() ? view.exam : null;
  const positionKey = exam === null ? null : `${exam.id}:${exam.position}`;
  const elapsed = useElapsed(positionKey);
  const remaining = useRemainingMs(exam === null ? null : exam.deadline());

  // 次の問題に変わったら、問題の先頭（画面の一番上）を出す
  useEffect(() => {
    if (positionKey !== null) window.scrollTo(0, 0);
  }, [positionKey]);

  const act = async (action: Parameters<typeof run>[0]): Promise<MockExam | null> => {
    if (pending) return null;
    setPending(true);
    setFailure(null);
    try {
      const updated = await run(action);
      if (updated.isFinished()) void navigate(`/exam/result/${updated.id}`, { replace: true, state: TO_RESULT });
      return updated;
    } catch (error) {
      setFailure({ at: positionKey, error });
      return null;
    } finally {
      setPending(false);
    }
  };

  // 時間切れ（開いたときに過ぎていたときも）: 締め切りの時刻で終わらせて結果へ（同じ模試では1回だけ）
  const timeUpFor = useRef<string | null>(null);
  const timeUp = exam !== null && remaining === 0;
  useEffect(() => {
    // 操作の途中なら、終わってから（その操作が時間切れで終わらせていれば、もう結果の画面へ移っている）
    if (!timeUp || pending || exam === null || timeUpFor.current === exam.id) return;
    timeUpFor.current = exam.id;
    setConfirmingFinish(false);
    setGridOpen(false);
    const ms = elapsed();
    void act((service) => service.finish(exam.id, ms));
    // 時間切れになったときに1回だけ動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeUp, pending, exam?.id]);

  const moveTo = (index: number) => {
    if (exam === null || index === exam.position) return;
    const ms = elapsed();
    void act((service) => service.moveTo(exam.id, index, ms));
  };
  /** 確認ダイアログの［採点する］（失敗したらダイアログの中に出す） */
  const finish = async () => {
    if (exam === null) return;
    const ms = elapsed();
    const finished = await run((service) => service.finish(exam.id, ms));
    void navigate(`/exam/result/${finished.id}`, { replace: true, state: TO_RESULT });
  };
  const error = failure !== null && failure.at === positionKey ? failure.error : null;

  const header = (
    <PageHeader
      title={exam === null ? '模試' : `${exam.position + 1} / ${exam.questionIds.length}`}
      leading={
        <button type="button" className="header-button header-button--icon" onClick={close} aria-label="模試を中断してホームへ（時間は進みます）">
          <CloseIcon />
        </button>
      }
      action={exam !== null && remaining !== null && <RemainingTime ms={remaining} />}
    />
  );

  if (state.status === 'loading' || (view !== null && view.exam.isFinished())) {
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
  if (exam === null) {
    return (
      <div className="page">
        {header}
        <main className="page__content">
          <StatusMessage>
            <p>途中の模試はありません。</p>
            <Link to="/exam" replace className="button button--primary">
              模試を始める
            </Link>
          </StatusMessage>
        </main>
      </div>
    );
  }

  const question = view!.questions.get(exam.currentId()) ?? null;
  const flagged = exam.isCurrentFlagged();
  return (
    <div className="page page--with-tall-bar">
      {header}
      <ProgressBar value={exam.answeredCount()} max={exam.questionIds.length} />
      <main className="page__content quiz">
        {question === null ? (
          <StatusMessage>
            <p>この問題は見つかりません（教材を削除した科目の問題です）。未回答として数えます。</p>
          </StatusMessage>
        ) : (
          <ExamQuestion
            // 問題ごとに作り直す（前の問題の選択肢のボタンを次の問題に使い回さない）
            key={positionKey}
            question={question}
            exam={exam}
            pending={pending}
            onChoose={(key) => void act((service) => service.select(exam.id, key))}
          />
        )}
        <button
          type="button"
          className={`flag-toggle${flagged ? ' flag-toggle--on' : ''}`}
          aria-pressed={flagged}
          disabled={pending}
          onClick={() => void act((service) => service.toggleFlag(exam.id))}
        >
          <span className="flag-toggle__box" aria-hidden="true">
            {flagged ? '⚑' : ''}
          </span>
          見直す
        </button>
        {error !== null && (
          <p className="form-error form-error--block" role="alert">
            {errorMessage(error)}
          </p>
        )}
      </main>
      <BottomActionBar stacked>
        <div className="bottom-bar__row">
          <button type="button" className="button button--secondary" disabled={pending || exam.isFirst()} onClick={() => moveTo(exam.position - 1)}>
            ‹ 前
          </button>
          <button type="button" className="button button--secondary" disabled={pending} onClick={() => setGridOpen(true)}>
            問題一覧
          </button>
          <button type="button" className="button button--primary" disabled={pending || exam.isLast()} onClick={() => moveTo(exam.position + 1)}>
            次 ›
          </button>
        </div>
        <button type="button" className="button button--secondary" disabled={pending} onClick={() => setConfirmingFinish(true)}>
          終了して採点
        </button>
      </BottomActionBar>
      <MockExamGridSheet
        open={gridOpen}
        exam={exam}
        onClose={() => setGridOpen(false)}
        onSelect={(index) => {
          setGridOpen(false);
          moveTo(index);
        }}
      />
      <ConfirmDialog
        open={confirmingFinish}
        title="終了して採点しますか？"
        message={finishConfirmMessage(exam)}
        confirmLabel="採点する"
        onConfirm={finish}
        onCancel={() => setConfirmingFinish(false)}
      />
    </div>
  );
}

/** 残り時間（残り5分からは色と「残りわずか」の読み上げでも示す。読み上げは自動では読まない: role="timer"） */
function RemainingTime({ ms }: { ms: number }) {
  const low = isRemainingLow(ms);
  return (
    <span role="timer" className={`exam-timer${low ? ' exam-timer--low' : ''}`}>
      <span className="exam-timer__label">{low ? '残りわずか' : '残り'}</span>
      <span className="exam-timer__time">{remainingText(ms)}</span>
    </span>
  );
}

function ExamQuestion({
  question,
  exam,
  pending,
  onChoose,
}: {
  question: Question;
  exam: MockExam;
  pending: boolean;
  onChoose: (key: ChoiceKey) => void;
}) {
  const order = exam.currentOrder();
  const selection = exam.currentSelection();
  return (
    <>
      <p className="quiz__meta">{questionMetaText(question)}</p>
      <p className="quiz__stem">{question.stem}</p>
      <ol className="choice-list" aria-label="選択肢">
        {order.keys.map((key) => (
          <li key={key}>
            <ChoiceButton
              label={order.labelOf(key)}
              text={question.choice(key).text}
              mark="none"
              sourceLabel={null}
              answered={false}
              selected={selection === key}
              disabled={pending}
              onChoose={() => onChoose(key)}
            />
          </li>
        ))}
      </ol>
    </>
  );
}
