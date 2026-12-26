import { SUBJECT_CODES, type SubjectCode } from '../question/SubjectCode';
import type { MockExam, MockExamPreset, MockExamSubjectScore, SubjectLookup } from './MockExam';

/** 推移の1回分（終わった模試の得点） */
export interface MockExamTrendPoint {
  readonly examId: string;
  readonly finishedAt: Date;
  readonly preset: MockExamPreset;
  readonly total: number;
  readonly correct: number;
}

/**
 * 模試の得点の推移（design.md 2.6。PR 23）。長さの違う模試も正答率でまとめて並べる（8.2 Q20）
 */
export interface MockExamTrend {
  /** 終わった順（古い順）。新しいほうから `pointLimit` 回まで */
  readonly points: readonly MockExamTrendPoint[];
  /** 科目ごとをまとめた回数（直近 `recentCount` 回。終わった模試が少なければその数） */
  readonly recentCount: number;
  /** 直近の回を合わせた科目ごとの得点。正答率の低い順（同じなら科目の順）。出した科目だけ */
  readonly bySubject: readonly MockExamSubjectScore[];
  /** 弱い科目（正答率が一番低い科目）。2科目以上あり、一番高い科目より低いときだけ。無ければ null */
  readonly weakest: SubjectCode | null;
}

/** a の正答率が b より低いか（割り算の誤差を避けて掛け算で比べる） */
function lowerRate(a: MockExamSubjectScore, b: MockExamSubjectScore): boolean {
  return a.correct * b.total < b.correct * a.total;
}

/**
 * 終わった模試（順は問わない。途中の模試は除く）から得点の推移を作る。
 * `pointLimit` は推移に並べる回数、`recentCount` は科目ごとにまとめる直近の回数（src/config/mockExam.ts）
 */
export function mockExamTrend(exams: readonly MockExam[], options: { readonly pointLimit: number; readonly recentCount: number; readonly subjectOf?: SubjectLookup }): MockExamTrend {
  const finished = exams
    .filter((exam) => exam.isFinished())
    .slice()
    .sort((a, b) => a.finishedAt!.getTime() - b.finishedAt!.getTime() || a.startedAt.getTime() - b.startedAt.getTime());
  const all = finished.map((exam) => {
    const result = exam.result(options.subjectOf);
    return { exam, point: { examId: exam.id, finishedAt: exam.finishedAt!, preset: exam.preset, total: result.total, correct: result.correct }, result };
  });
  const points = all.slice(Math.max(0, all.length - options.pointLimit)).map((entry) => entry.point);
  const recent = all.slice(Math.max(0, all.length - options.recentCount));
  const bySubject = SUBJECT_CODES.map((subject) => {
    const scores = recent.flatMap((entry) => entry.result.bySubject.filter((score) => score.subject === subject));
    return {
      subject,
      total: scores.reduce((sum, score) => sum + score.total, 0),
      correct: scores.reduce((sum, score) => sum + score.correct, 0),
    };
  })
    .filter((score) => score.total > 0)
    .sort((a, b) => (lowerRate(a, b) ? -1 : lowerRate(b, a) ? 1 : SUBJECT_CODES.indexOf(a.subject) - SUBJECT_CODES.indexOf(b.subject)));
  const lowest = bySubject[0];
  const highest = bySubject.reduce<MockExamSubjectScore | undefined>((best, score) => (best === undefined || lowerRate(best, score) ? score : best), undefined);
  const weakest = bySubject.length >= 2 && lowest !== undefined && highest !== undefined && lowerRate(lowest, highest) ? lowest.subject : null;

  return { points, recentCount: recent.length, bySubject, weakest };
}
