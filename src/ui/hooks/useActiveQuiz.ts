import { useCallback, useEffect, useRef, useState } from 'react';
import type { QuizService } from '../../application/quiz/QuizService';
import type { Question } from '../../domain/question/Question';
import type { QuizSession } from '../../domain/quiz/QuizSession';
import { useServices } from '../ServiceContext';
import type { LoadState } from './useTextbooks';

/** 演習の画面に出すもの（いまの問題が無ければ question は null: 取り込みを消した科目など） */
export interface QuizView {
  readonly session: QuizSession;
  readonly question: Question | null;
}

async function viewOf(quiz: QuizService, session: QuizSession | null): Promise<QuizView | null> {
  if (session === null) return null;
  return { session, question: await quiz.questionOf(session.currentId()) };
}

/**
 * 途中の演習と、いまの問題。変更の通知（別のタブでの変更も）で読み直す。
 * 答える・進むなどの操作は run で行い、返ってきたセッションをそのまま出す（操作の途中の通知での読み直しは、
 * 操作が終わるまで待つ。保存の途中の古い状態を出して画面が戻らないように）
 */
export function useActiveQuiz(): {
  state: LoadState<QuizView | null>;
  run: (action: (quiz: QuizService) => Promise<QuizSession>) => Promise<QuizSession>;
} {
  const { quiz } = useServices();
  const [state, setState] = useState<LoadState<QuizView | null>>({ status: 'loading' });
  const generation = useRef(0);
  const busy = useRef(false);
  const reloadAfterRun = useRef(false);
  const mounted = useRef(true);

  const load = useCallback(() => {
    if (busy.current) {
      reloadAfterRun.current = true;
      return;
    }
    const current = ++generation.current;
    quiz
      .activeSession()
      .then((session) => viewOf(quiz, session))
      .then(
        (data) => {
          if (mounted.current && current === generation.current) setState({ status: 'ready', data });
        },
        (error: unknown) => {
          if (mounted.current && current === generation.current) setState({ status: 'error', error });
        },
      );
  }, [quiz]);

  useEffect(() => {
    mounted.current = true;
    load();
    const unsubscribe = quiz.subscribe(load);
    return () => {
      mounted.current = false;
      unsubscribe();
    };
  }, [quiz, load]);

  const run = useCallback(
    async (action: (quiz: QuizService) => Promise<QuizSession>): Promise<QuizSession> => {
      busy.current = true;
      // 操作の前に始めた読み込みの結果は使わない
      generation.current++;
      try {
        const session = await action(quiz);
        const view = await viewOf(quiz, session);
        if (mounted.current) setState({ status: 'ready', data: view });
        return session;
      } finally {
        busy.current = false;
        if (reloadAfterRun.current) {
          reloadAfterRun.current = false;
          load();
        }
      }
    },
    [quiz, load],
  );

  return { state, run };
}
