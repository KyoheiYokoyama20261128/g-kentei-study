import { useState } from 'react';
import type { QuestionId } from '../../domain/question/QuestionId';
import { UNSURE_LABEL } from '../format/quiz';
import { useLoad } from '../hooks/useLoad';
import { useServices } from '../ServiceContext';

/** 答えた後: どの回答に付けるか */
export interface UnsureTarget {
  readonly answerId: string;
  readonly questionId: QuestionId;
}

/**
 * 演習（S3）の下のバーの［自信なし］（押すたびに付ける・外す。aria-pressed。design.md 5.3。PR 20）。
 * 答える前は呼ぶ側の下書き（draft）を切り替え、答えるときに一緒に保存する。
 * 答えた後（target あり）は記録から読み、押したら保存する（保存の通知で読み直す）。
 * 回答が変わったら前の回答の値を出さないよう、呼ぶ側で key={answerId} にして作り直すこと
 */
export function UnsureButton({
  target,
  draft,
  onDraftChange,
  disabled,
  onError,
}: {
  target: UnsureTarget | null;
  draft: boolean;
  onDraftChange: (unsure: boolean) => void;
  disabled: boolean;
  onError: (error: unknown) => void;
}) {
  const { learning } = useServices();
  const state = useLoad(
    async () => (target === null ? null : (await learning.recordOf(target.questionId)).isUnsure(target.answerId)),
    (listener) => learning.subscribe(listener),
    [learning, target?.answerId, target?.questionId],
  );
  /** 押した後の値（保存して読み直すまでのあいだも、押したとおりに見せる） */
  const [pressed, setPressed] = useState<{ value: boolean; saved: boolean } | null>(null);
  // 答えた直後の読み込み中は、答える前の値を見せる（ちらつかないように）
  const loaded = state.status === 'ready' ? state.data : state.status === 'loading' ? draft : null;
  // 保存した後に読み直した値が追いついたら、押した値はもう要らない
  if (pressed !== null && pressed.saved && state.status === 'ready' && loaded === pressed.value) setPressed(null);
  const unsure = target === null ? draft : pressed !== null ? pressed.value : loaded;

  const toggle = () => {
    if (unsure === null) return;
    const next = !unsure;
    if (target === null) {
      onDraftChange(next);
      return;
    }
    setPressed({ value: next, saved: false });
    learning.setUnsure(target.answerId, target.questionId, next).then(
      () => setPressed((current) => (current !== null && current.value === next ? { value: next, saved: true } : current)),
      (error: unknown) => {
        setPressed(null);
        onError(error);
      },
    );
  };

  return (
    <button
      type="button"
      className={`button button--secondary unsure-button${unsure === true ? ' unsure-button--on' : ''}`}
      aria-pressed={unsure === true}
      disabled={disabled || unsure === null}
      onClick={toggle}
    >
      <span className="unsure-button__check" aria-hidden="true">
        {unsure === true ? '✓' : ''}
      </span>
      {UNSURE_LABEL}
    </button>
  );
}
