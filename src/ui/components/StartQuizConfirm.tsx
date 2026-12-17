import type { StartQuizConfirmProps } from '../hooks/useStartQuiz';
import { ConfirmDialog } from './ConfirmDialog';

/** 途中の演習があるときに新しく始めるかの確認（D1。useStartQuiz の confirm を渡す） */
export function StartQuizConfirm(props: StartQuizConfirmProps) {
  return <ConfirmDialog title="新しく始めますか？" confirmLabel="始める" {...props} />;
}
