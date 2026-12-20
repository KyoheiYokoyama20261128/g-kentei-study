import { easyExplanationFor, type EasyExplanation } from '../../domain/question/EasyExplanation';
import type { Question } from '../../domain/question/Question';
import { useServices } from '../ServiceContext';
import { useLoad } from './useLoad';

/**
 * その問題に出すやさしい解説（design.md 4.9）。無い・読み込み中・読めない・正答の記号が違えば null
 * （やさしい解説は補助なので、読めなくても教材の解説はいつもどおり出す）。取り込み・削除の通知で読み直す
 */
export function useEasyExplanation(question: Pick<Question, 'id' | 'correctKey'>): EasyExplanation | null {
  const { easyExplanations } = useServices();
  const state = useLoad(
    () => easyExplanations.findAll(),
    (listener) => easyExplanations.subscribe(listener),
    [easyExplanations],
  );
  return state.status === 'ready' ? easyExplanationFor(question, state.data) : null;
}
