import type { Ref } from 'react';
import { verdict } from '../format/quiz';

/**
 * 採点の結果（○ 正解 / ✗ 不正解 正解は ウ。色・記号・文字で示す。design.md 5.4）。
 * 読み上げは「不正解。正解はウ」と読ませ（role="status"）、答えた直後はここにフォーカスを移す
 */
export function AnswerVerdict({ isCorrect, correctLabel, ref }: { isCorrect: boolean; correctLabel: string; ref?: Ref<HTMLDivElement> }) {
  const v = verdict(isCorrect, correctLabel);
  return (
    <div ref={ref} tabIndex={-1} role="status" className={`verdict verdict--${isCorrect ? 'correct' : 'wrong'}`}>
      <span className="visually-hidden">{v.spoken}</span>
      <span className="verdict__mark" aria-hidden="true">
        {v.mark}
      </span>
      <span className="verdict__title" aria-hidden="true">
        {v.title}
      </span>
      {v.detail !== '' && (
        <span className="verdict__detail" aria-hidden="true">
          {v.detail}
        </span>
      )}
    </div>
  );
}
