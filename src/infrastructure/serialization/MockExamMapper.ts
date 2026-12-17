import { MockExam, type MockExamOutcome } from '../../domain/exam/MockExam';
import type { ChoiceKey } from '../../domain/question/ChoiceKey';
import { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import type { QuestionId } from '../../domain/question/QuestionId';
import { CorruptDataError } from './errors';
import {
  asCorrupt,
  isRecord,
  parseDate,
  parseDateOrNull,
  requireArray,
  requireNumber,
  requireString,
  requireStringArray,
} from './fieldReaders';

/** 模試の種類（sessions ストアの kind。演習は 'practice'） */
export const MOCK_KIND = 'mock';

/** IndexedDB の sessions の模試のレコード（版1。design.md 3.3）。問題 ID・記号・時刻・数値だけで、教材の文を持たない */
export interface MockExamRecord {
  readonly id: string;
  readonly kind: typeof MOCK_KIND;
  readonly preset: { readonly questionCount: number; readonly timeLimitMs: number };
  readonly questionIds: readonly string[];
  /** 問題ごとの選択肢の表示の順（"cabd"） */
  readonly choiceOrders: readonly string[];
  /** 選んだ肢（教材の記号 "a"〜"d"）か null */
  readonly selections: readonly (string | null)[];
  readonly flagged: readonly boolean[];
  readonly timeSpentMs: readonly number[];
  readonly position: number;
  readonly startedAt: string;
  readonly updatedAt: string;
  readonly finishedAt: string | null;
  /** 採点の結果（'correct' | 'wrong' | 'unanswered'）。途中は null */
  readonly outcomes: readonly string[] | null;
}

export function mockExamToRecord(exam: MockExam): MockExamRecord {
  return {
    id: exam.id,
    kind: MOCK_KIND,
    preset: { questionCount: exam.preset.questionCount, timeLimitMs: exam.preset.timeLimitMs },
    questionIds: [...exam.questionIds],
    choiceOrders: exam.choiceOrders.map((order) => order.toString()),
    selections: [...exam.selections],
    flagged: [...exam.flagged],
    timeSpentMs: [...exam.timeSpentMs],
    position: exam.position,
    startedAt: exam.startedAt.toISOString(),
    updatedAt: exam.updatedAt.toISOString(),
    finishedAt: exam.finishedAt === null ? null : exam.finishedAt.toISOString(),
    outcomes: exam.outcomes === null ? null : [...exam.outcomes],
  };
}

function selectionFromRaw(raw: unknown, path: string): ChoiceKey | null {
  if (raw === null) return null;
  if (typeof raw !== 'string') throw new CorruptDataError(`${path} が不正です`);
  return raw as ChoiceKey;
}

function outcomesFromRaw(obj: Record<string, unknown>, path: string): MockExamOutcome[] | null {
  if (!('outcomes' in obj)) throw new CorruptDataError(`${path}.outcomes がありません`);
  if (obj.outcomes === null) return null;
  return requireStringArray(obj, 'outcomes', path) as MockExamOutcome[];
}

/** レコード → 模試。形が違えば CorruptDataError（文言は項目の名前だけ） */
export function mockExamFromRecord(raw: unknown): MockExam {
  if (!isRecord(raw)) throw new CorruptDataError('mockExam の形式が不正です');
  const path = 'mockExam';
  if (raw.kind !== MOCK_KIND) throw new CorruptDataError(`${path}.kind が不正です`);
  const preset = raw.preset;
  if (!isRecord(preset)) throw new CorruptDataError(`${path}.preset の形式が不正です`);
  const flagged = requireArray(raw, 'flagged', path);
  if (flagged.some((f) => typeof f !== 'boolean')) throw new CorruptDataError(`${path}.flagged が不正です`);
  const timeSpentMs = requireArray(raw, 'timeSpentMs', path);
  if (timeSpentMs.some((ms) => typeof ms !== 'number')) throw new CorruptDataError(`${path}.timeSpentMs が不正です`);
  const snapshot = {
    id: requireString(raw, 'id', path),
    preset: {
      questionCount: requireNumber(preset, 'questionCount', `${path}.preset`),
      timeLimitMs: requireNumber(preset, 'timeLimitMs', `${path}.preset`),
    },
    questionIds: requireStringArray(raw, 'questionIds', path) as QuestionId[],
    choiceOrders: requireStringArray(raw, 'choiceOrders', path).map((text) => asCorrupt(path, () => ChoiceOrder.parse(text))),
    selections: requireArray(raw, 'selections', path).map((s, i) => selectionFromRaw(s, `${path}.selections[${i}]`)),
    flagged: flagged as boolean[],
    timeSpentMs: timeSpentMs as number[],
    position: requireNumber(raw, 'position', path),
    startedAt: parseDate(raw, 'startedAt', path),
    updatedAt: parseDate(raw, 'updatedAt', path),
    finishedAt: parseDateOrNull(raw, 'finishedAt', path),
    outcomes: outcomesFromRaw(raw, path),
  };
  return asCorrupt(path, () => MockExam.restore(snapshot));
}
