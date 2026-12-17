import { useState } from 'react';
import type { QuestionId } from '../../domain/question/QuestionId';
import { useLoad } from '../hooks/useLoad';
import { useServices } from '../ServiceContext';
import { StarIcon } from './icons';

/**
 * ヘッダーの ☆（ブックマーク。演習 S3・問題の詳細 S5。design.md 5.3）。押すたびに付ける・外す。
 * 付いているかは記録から読み、保存の通知で読み直す（別のタブで変えても合う）。
 * 問題が変わったら前の問題の印を出さないよう、呼ぶ側で key={questionId} にして作り直すこと
 */
export function BookmarkButton({ questionId }: { questionId: QuestionId }) {
  const { learning } = useServices();
  const state = useLoad(
    async () => (await learning.recordOf(questionId)).isBookmarked(),
    (listener) => learning.subscribe(listener),
    [learning, questionId],
  );
  /** 押した後の値（保存して読み直すまでのあいだも、押したとおりに見せる） */
  const [pressed, setPressed] = useState<{ value: boolean; saved: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const loaded = state.status === 'ready' ? state.data : null;
  // 保存した後に読み直した値が追いついたら、押した値はもう要らない
  if (pressed !== null && pressed.saved && loaded === pressed.value) setPressed(null);
  const bookmarked = pressed !== null ? pressed.value : loaded;

  const toggle = () => {
    if (bookmarked === null) return;
    const next = !bookmarked;
    setPressed({ value: next, saved: false });
    setFailed(false);
    learning.setBookmark(questionId, next).then(
      () => setPressed((current) => (current !== null && current.value === next ? { value: next, saved: true } : current)),
      () => {
        setPressed(null);
        setFailed(true);
      },
    );
  };

  return (
    <button
      type="button"
      className={`header-button header-button--icon bookmark-button${bookmarked === true ? ' bookmark-button--on' : ''}`}
      aria-pressed={bookmarked === true}
      aria-label={failed ? 'ブックマーク（保存できませんでした）' : 'ブックマーク'}
      disabled={bookmarked === null}
      onClick={toggle}
    >
      <StarIcon filled={bookmarked === true} />
    </button>
  );
}
