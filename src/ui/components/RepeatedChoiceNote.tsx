import type { ChoiceKey } from '../../domain/question/ChoiceKey';
import { REPEATED_MISTAKE_COUNT } from '../../domain/learning/LearningRecord';
import type { QuestionId } from '../../domain/question/QuestionId';
import { repeatedChoiceNote } from '../format/quiz';
import { useLoad } from '../hooks/useLoad';
import { useServices } from '../ServiceContext';

/**
 * 演習（S3）で間違えたとき、前にも同じ誤りの肢を選んでいたら結果の下に知らせる（design.md 5.3。PR 22）。
 * 回数は記録から読む（いま答えた回も入る）。label は表示の記号（シャッフルしていても選んだ肢の記号）
 */
export function RepeatedChoiceNote({ questionId, chosenKey, label }: { questionId: QuestionId; chosenKey: ChoiceKey; label: string }) {
  const { learning } = useServices();
  const state = useLoad(
    async () => (await learning.recordOf(questionId)).wrongCountOf(chosenKey),
    (listener) => learning.subscribe(listener),
    [learning, questionId, chosenKey],
  );
  if (state.status !== 'ready' || state.data < REPEATED_MISTAKE_COUNT) return null;
  return (
    <p className="repeat-note">
      <span className="repeat-note__mark" aria-hidden="true">
        !
      </span>
      <span>{repeatedChoiceNote(label, state.data)}</span>
    </p>
  );
}
