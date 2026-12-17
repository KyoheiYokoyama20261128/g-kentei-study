import { Answer, type AnswerMode } from '../domain/learning/Answer';
import type { ChoiceKey } from '../domain/question/ChoiceKey';
import type { Question } from '../domain/question/Question';

let counter = 0;

/** テスト用の回答（架空の問題に答えたもの）。正誤は chosenKey で決まる。correct: true なら正答を選ぶ */
export function answerTo(
  question: Question,
  options: { at: Date | string; chosenKey?: ChoiceKey; correct?: boolean; id?: string; elapsedMs?: number; mode?: AnswerMode; sessionId?: string | null },
): Answer {
  const wrongKey = (['a', 'b', 'c', 'd'] as const).find((k) => k !== question.correctKey)!;
  const chosenKey = options.chosenKey ?? (options.correct === false ? wrongKey : question.correctKey);
  counter += 1;
  return Answer.create({
    id: options.id ?? `answer-${counter}`,
    question,
    chosenKey,
    now: new Date(options.at),
    elapsedMs: options.elapsedMs ?? 30_000,
    mode: options.mode ?? 'practice',
    sessionId: options.sessionId ?? null,
  });
}
