import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { QuizCriteria } from '../../domain/quiz/QuizCriteria';
import type { QuizSession } from '../../domain/quiz/QuizSession';
import { positionText } from '../format/quiz';
import { FORWARD, type NavState } from '../navigation';
import { useServices } from '../ServiceContext';

/** 「新しく始めますか？」の確認ダイアログに渡すもの（StartQuizConfirm） */
export interface StartQuizConfirmProps {
  readonly open: boolean;
  readonly message: string | undefined;
  /** 失敗したら例外を投げる（ダイアログの中に出す） */
  readonly onConfirm: () => Promise<void>;
  readonly onCancel: () => void;
}

export interface StartQuiz {
  /** 始めている間（ボタンを押せなくする） */
  readonly pending: boolean;
  /** 始められなかったときのエラー（画面に出す） */
  readonly error: unknown;
  /** 途中の演習があれば確認ダイアログを開き、無ければすぐに始めて演習の画面へ */
  readonly begin: (criteria: QuizCriteria) => Promise<void>;
  /** 検索で当たった問題を始める（S14。PR 24。探した語は保存しない）。ほかは begin と同じ */
  readonly beginSearch: (query: string) => Promise<void>;
  readonly confirm: StartQuizConfirmProps;
}

/** 何で始めるか（出題条件か、検索の語か） */
type Plan = { readonly kind: 'criteria'; readonly criteria: QuizCriteria } | { readonly kind: 'search'; readonly query: string };

/**
 * 出題条件（S2）・間違いノート（S8）・学習診断（S12）から演習を始める（design.md 5.2）。
 * 途中の演習があれば「新しく始めますか？」を出す（S4 のやり直しと同じ文言）。
 * 始めたら演習の画面の「×」でこの画面ではなくホームに戻るよう、この画面を履歴から置き換える
 * （戻れるかどうかはこの画面の state をそのまま渡す。URL を直接開いたときは「×」がホームに置き換える）。
 * ホームから始めるとき（今日のメニュー。PR 18）は `from: 'home'` で、ホームを履歴に残して進む（「すぐに解く」と同じ）
 */
export function useStartQuiz(options: { readonly from?: 'page' | 'home' } = {}): StartQuiz {
  const fromHome = options.from === 'home';
  const { quiz } = useServices();
  const navigate = useNavigate();
  const location = useLocation();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  /** 始めようとした条件と、そのときの途中の演習（確認ダイアログに出す） */
  const [confirming, setConfirming] = useState<{ active: QuizSession; plan: Plan } | null>(null);

  const start = async (plan: Plan) => {
    if (plan.kind === 'criteria') await quiz.start(plan.criteria);
    else await quiz.startSearch(plan.query);
    if (fromHome) void navigate('/quiz', { state: FORWARD });
    else void navigate('/quiz', { replace: true, state: location.state as NavState | null });
  };

  const begin = async (plan: Plan) => {
    setPending(true);
    setError(null);
    try {
      const active = await quiz.activeSession();
      if (active === null) {
        // 始めたら画面を移るので、押せないままにしておく
        await start(plan);
        return;
      }
      setConfirming({ active, plan });
    } catch (e) {
      setError(e);
    }
    setPending(false);
  };

  return {
    pending,
    error,
    begin: (criteria) => begin({ kind: 'criteria', criteria }),
    beginSearch: (query) => begin({ kind: 'search', query }),
    confirm: {
      open: confirming !== null,
      message: confirming === null ? undefined : `途中の演習（${positionText(confirming.active)}）は終わりにします。答えた記録は残ります。`,
      onConfirm: async () => {
        if (confirming !== null) await start(confirming.plan);
      },
      onCancel: () => setConfirming(null),
    },
  };
}
