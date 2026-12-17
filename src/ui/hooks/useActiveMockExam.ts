import { useCallback, useEffect, useRef, useState } from 'react';
import type { MockExamService } from '../../application/exam/MockExamService';
import type { MockExam } from '../../domain/exam/MockExam';
import type { Question } from '../../domain/question/Question';
import type { QuestionId } from '../../domain/question/QuestionId';
import { useServices } from '../ServiceContext';
import type { LoadState } from './useTextbooks';

/** 模試の画面に出すもの（問題は模試のすべての問題。見つからない問題は入っていない: 取り込みを消した科目など） */
export interface MockExamView {
  readonly exam: MockExam;
  readonly questions: ReadonlyMap<QuestionId, Question>;
}

/**
 * 途中の模試と、その問題。変更の通知（別のタブでの変更も）で読み直す（読むだけ。締め切りを過ぎていれば画面が finish で終わらせる）。
 * 選ぶ・移るなどの操作は run で行い、返ってきた模試をそのまま出す（操作の途中の通知での読み直しは、操作が終わるまで待つ。useActiveQuiz と同じ）
 */
export function useActiveMockExam(): {
  state: LoadState<MockExamView | null>;
  run: (action: (service: MockExamService) => Promise<MockExam>) => Promise<MockExam>;
} {
  const { mockExam } = useServices();
  const [state, setState] = useState<LoadState<MockExamView | null>>({ status: 'loading' });
  const generation = useRef(0);
  const busy = useRef(false);
  const reloadAfterRun = useRef(false);
  const mounted = useRef(true);
  /** 問題は模試ごとに1回だけ読む（操作のたびに読み直さない） */
  const questionsOf = useRef<{ examId: string; questions: ReadonlyMap<QuestionId, Question> } | null>(null);

  const viewOf = useCallback(
    async (exam: MockExam | null, reloadQuestions: boolean): Promise<MockExamView | null> => {
      if (exam === null) return null;
      const cached = questionsOf.current;
      if (!reloadQuestions && cached !== null && cached.examId === exam.id) return { exam, questions: cached.questions };
      const questions = await mockExam.questionsOf(exam.questionIds);
      questionsOf.current = { examId: exam.id, questions };
      return { exam, questions };
    },
    [mockExam],
  );

  const load = useCallback(() => {
    if (busy.current) {
      reloadAfterRun.current = true;
      return;
    }
    const current = ++generation.current;
    mockExam
      .current()
      // 通知での読み直しでは問題も読み直す（ほかのタブで取り込み・削除したとき）
      .then((exam) => viewOf(exam, true))
      .then(
        (data) => {
          if (mounted.current && current === generation.current) setState({ status: 'ready', data });
        },
        (error: unknown) => {
          if (mounted.current && current === generation.current) setState({ status: 'error', error });
        },
      );
  }, [mockExam, viewOf]);

  useEffect(() => {
    mounted.current = true;
    load();
    const unsubscribe = mockExam.subscribe(load);
    return () => {
      mounted.current = false;
      unsubscribe();
    };
  }, [mockExam, load]);

  const run = useCallback(
    async (action: (service: MockExamService) => Promise<MockExam>): Promise<MockExam> => {
      busy.current = true;
      // 操作の前に始めた読み込みの結果は使わない
      generation.current++;
      try {
        const exam = await action(mockExam);
        const view = await viewOf(exam, false);
        if (mounted.current) setState({ status: 'ready', data: view });
        return exam;
      } finally {
        busy.current = false;
        if (reloadAfterRun.current) {
          reloadAfterRun.current = false;
          load();
        }
      }
    },
    [mockExam, load, viewOf],
  );

  return { state, run };
}
