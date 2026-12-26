import { Answer } from '../learning/Answer';
import { isChoiceKey, type ChoiceKey } from '../question/ChoiceKey';
import type { ChoiceOrder } from '../question/ChoiceOrder';
import type { Question } from '../question/Question';
import { QuestionId } from '../question/QuestionId';
import { SUBJECT_CODES, type SubjectCode } from '../question/SubjectCode';
import { DomainError, ValidationError } from '../shared/errors';

/** 模試の長さ（問題の数と制限時間。選べるものは src/config/mockExam.ts） */
export interface MockExamPreset {
  readonly questionCount: number;
  readonly timeLimitMs: number;
}

/**
 * 位置ごとの採点の結果（終わったときに決めて持つ。後で問題を取り込み直しても、そのときの結果を残す）。
 * 未回答は不正解として数える。問題が見つからない（取り込みを消した科目）ものは採点できないので未回答と同じにする
 */
export type MockExamOutcome = 'correct' | 'wrong' | 'unanswered';

export interface MockExamSnapshot {
  readonly id: string;
  readonly preset: MockExamPreset;
  readonly questionIds: readonly QuestionId[];
  readonly choiceOrders: readonly ChoiceOrder[];
  /** 選んだ肢（教材の記号）。終わるまで変えられる。採点はしない */
  readonly selections: readonly (ChoiceKey | null)[];
  /** 「見直す」の印 */
  readonly flagged: readonly boolean[];
  /** 問題ごとに表示していた時間の合計（アプリが裏にいた時間は除く。回答の所要時間に使う） */
  readonly timeSpentMs: readonly number[];
  readonly position: number;
  readonly startedAt: Date;
  readonly updatedAt: Date;
  readonly finishedAt: Date | null;
  /** 採点の結果（終わったら決まる。途中は null） */
  readonly outcomes: readonly MockExamOutcome[] | null;
}

/** 科目ごとの得点 */
export interface MockExamSubjectScore {
  readonly subject: SubjectCode;
  readonly total: number;
  readonly correct: number;
}

/** 問題 ID の科目を答える（分からなければ null） */
export type SubjectLookup = (id: QuestionId) => SubjectCode | null;

/** いまある問題から科目を探す。消した問題は ID の科目（教材の問題だけ分かる。追加した問題は null で、科目ごとの得点に入らない） */
export function subjectLookup(questions: ReadonlyMap<QuestionId, Question>): SubjectLookup {
  return (id) => questions.get(id)?.subject ?? QuestionId.subjectOf(id);
}

/** 模試の結果（design.md 2.6）。未回答は不正解として数える */
export interface MockExamResult {
  readonly total: number;
  readonly correct: number;
  /** 答えて不正解だった数 */
  readonly wrong: number;
  readonly unanswered: number;
  /** 出した科目だけ（科目の順） */
  readonly bySubject: readonly MockExamSubjectScore[];
  /** 始めてから終わるまでの時間（時間切れなら制限時間） */
  readonly usedMs: number;
}

function validDate(field: string, date: Date): Date {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) throw new ValidationError(field, `${field} が日時ではありません`);
  return new Date(date.getTime());
}

function validPreset(preset: MockExamPreset): MockExamPreset {
  if (!Number.isInteger(preset.questionCount) || preset.questionCount < 1) {
    throw new ValidationError('preset', `問題の数が違います（${preset.questionCount}）`);
  }
  if (!Number.isInteger(preset.timeLimitMs) || preset.timeLimitMs < 1) throw new ValidationError('preset', `制限時間が違います（${preset.timeLimitMs}）`);
  return Object.freeze({ questionCount: preset.questionCount, timeLimitMs: preset.timeLimitMs });
}

const OUTCOMES: readonly MockExamOutcome[] = ['correct', 'wrong', 'unanswered'];

/** 所要時間に足す値（数でない・負なら 0） */
function elapsedToAdd(ms: number): number {
  return Number.isFinite(ms) && ms > 0 ? Math.round(ms) : 0;
}

/**
 * 模試（design.md 2.6）。出題の順・選択肢の表示の順は始めたときに決める。選ぶだけで採点せず、終わったときにまとめて採点する。
 * 時計は止めない（閉じても進む。本番と同じ。design.md 8.2 Q9）。不変で、操作は新しい模試を返す
 */
export class MockExam {
  private constructor(
    readonly id: string,
    readonly preset: MockExamPreset,
    readonly questionIds: readonly QuestionId[],
    readonly choiceOrders: readonly ChoiceOrder[],
    readonly selections: readonly (ChoiceKey | null)[],
    readonly flagged: readonly boolean[],
    readonly timeSpentMs: readonly number[],
    readonly position: number,
    readonly startedAt: Date,
    readonly updatedAt: Date,
    readonly finishedAt: Date | null,
    readonly outcomes: readonly MockExamOutcome[] | null,
  ) {}

  /** 始める。問題が0問なら ValidationError */
  static start(params: {
    id: string;
    preset: MockExamPreset;
    questionIds: readonly QuestionId[];
    choiceOrders: readonly ChoiceOrder[];
    now: Date;
  }): MockExam {
    const blank = <T>(value: T) => params.questionIds.map(() => value);
    return MockExam.restore({
      ...params,
      selections: blank(null),
      flagged: blank(false),
      timeSpentMs: blank(0),
      position: 0,
      startedAt: params.now,
      updatedAt: params.now,
      finishedAt: null,
      outcomes: null,
    });
  }

  /** 保存した形から（検証する。合わなければ ValidationError） */
  static restore(snapshot: MockExamSnapshot): MockExam {
    if (snapshot.id.trim() === '') throw new ValidationError('id', 'ID が空です');
    const total = snapshot.questionIds.length;
    if (total === 0) throw new ValidationError('questionIds', '出せる問題がありません');
    if (new Set(snapshot.questionIds).size !== total) throw new ValidationError('questionIds', '同じ問題が2回入っています');
    for (const [field, list] of [
      ['choiceOrders', snapshot.choiceOrders],
      ['selections', snapshot.selections],
      ['flagged', snapshot.flagged],
      ['timeSpentMs', snapshot.timeSpentMs],
    ] as const) {
      if (list.length !== total) throw new ValidationError(field, `${field} の数が問題の数と合いません`);
    }
    if (snapshot.selections.some((key) => key !== null && !isChoiceKey(key))) throw new ValidationError('selections', '選んだ肢の記号が違います');
    if (snapshot.flagged.some((f) => typeof f !== 'boolean')) throw new ValidationError('flagged', '見直すの印が真偽値ではありません');
    if (snapshot.timeSpentMs.some((ms) => !Number.isInteger(ms) || ms < 0)) throw new ValidationError('timeSpentMs', '表示していた時間が違います');
    if (!Number.isInteger(snapshot.position) || snapshot.position < 0 || snapshot.position >= total) {
      throw new ValidationError('position', `位置が範囲の外です（${snapshot.position}）`);
    }
    if ((snapshot.finishedAt === null) !== (snapshot.outcomes === null)) {
      throw new ValidationError('outcomes', '採点の結果は終わった模試にだけあります');
    }
    if (snapshot.outcomes !== null) {
      if (snapshot.outcomes.length !== total) throw new ValidationError('outcomes', '採点の結果の数が問題の数と合いません');
      if (snapshot.outcomes.some((o) => !OUTCOMES.includes(o))) throw new ValidationError('outcomes', '採点の結果の形が違います');
    }
    return new MockExam(
      snapshot.id,
      validPreset(snapshot.preset),
      Object.freeze(snapshot.questionIds.map((id) => QuestionId.parse(id))),
      Object.freeze([...snapshot.choiceOrders]),
      Object.freeze([...snapshot.selections]),
      Object.freeze([...snapshot.flagged]),
      Object.freeze([...snapshot.timeSpentMs]),
      snapshot.position,
      validDate('startedAt', snapshot.startedAt),
      validDate('updatedAt', snapshot.updatedAt),
      snapshot.finishedAt === null ? null : validDate('finishedAt', snapshot.finishedAt),
      snapshot.outcomes === null ? null : Object.freeze([...snapshot.outcomes]),
    );
  }

  /** 締め切りの時刻（始めた時刻 + 制限時間） */
  deadline(): Date {
    return new Date(this.startedAt.getTime() + this.preset.timeLimitMs);
  }

  /** 残り時間（0 以上。終わっていれば 0） */
  remainingMs(now: Date): number {
    if (this.isFinished()) return 0;
    return Math.max(0, this.deadline().getTime() - now.getTime());
  }

  /** 締め切りを過ぎたか（終わっていなくても。開き直したときに締め切りで終わらせる） */
  isTimeUp(now: Date): boolean {
    return now.getTime() >= this.deadline().getTime();
  }

  isFinished(): boolean {
    return this.finishedAt !== null;
  }

  currentId(): QuestionId {
    return this.questionIds[this.position]!;
  }

  currentOrder(): ChoiceOrder {
    return this.choiceOrders[this.position]!;
  }

  currentSelection(): ChoiceKey | null {
    return this.selections[this.position] ?? null;
  }

  isCurrentFlagged(): boolean {
    return this.flagged[this.position] ?? false;
  }

  isFirst(): boolean {
    return this.position === 0;
  }

  isLast(): boolean {
    return this.position === this.questionIds.length - 1;
  }

  /** 選んだ問題の数 */
  answeredCount(): number {
    return this.selections.filter((key) => key !== null).length;
  }

  unansweredCount(): number {
    return this.questionIds.length - this.answeredCount();
  }

  flaggedCount(): number {
    return this.flagged.filter(Boolean).length;
  }

  /** いまの問題の肢を選ぶ（選び直せる）。終わった・時間切れなら DomainError */
  select(key: ChoiceKey, now: Date): MockExam {
    this.assertOpen(now);
    if (!isChoiceKey(key)) throw new ValidationError('key', '選んだ肢の記号が違います');
    return this.with({ selections: this.replaceAt(this.selections, key), updatedAt: now });
  }

  /** いまの問題の「見直す」の印を付ける・外す */
  toggleFlag(now: Date): MockExam {
    this.assertOpen(now);
    return this.with({ flagged: this.replaceAt(this.flagged, !this.isCurrentFlagged()), updatedAt: now });
  }

  /** ほかの問題へ。離れる問題の表示時間（画面で測った分）を足す。範囲の外なら ValidationError */
  moveTo(index: number, elapsedMs: number, now: Date): MockExam {
    this.assertOpen(now);
    if (!Number.isInteger(index) || index < 0 || index >= this.questionIds.length) {
      throw new ValidationError('position', `位置が範囲の外です（${index}）`);
    }
    return this.with({ timeSpentMs: this.addTimeSpent(elapsedMs), position: index, updatedAt: now });
  }

  /**
   * 終わって採点する（途中の「終了して採点」・時間切れ）。終わった時刻は締め切りを越えない（開き直したときに時間切れなら、締め切りの時刻）。
   * いまの問題の表示時間（画面で測った分）を足す。`questions` に無い問題は採点できないので未回答と同じにする。終わっていればそのまま
   */
  finish(now: Date, elapsedMs: number, questions: ReadonlyMap<QuestionId, Question>): MockExam {
    if (this.isFinished()) return this;
    const finishedAt = new Date(Math.min(now.getTime(), this.deadline().getTime()));
    const outcomes = this.questionIds.map((id, i): MockExamOutcome => {
      const key = this.selections[i] ?? null;
      const question = questions.get(id);
      if (key === null || question === undefined) return 'unanswered';
      return question.isCorrect(key) ? 'correct' : 'wrong';
    });
    return this.with({ timeSpentMs: this.addTimeSpent(elapsedMs), updatedAt: finishedAt, finishedAt, outcomes });
  }

  /**
   * 採点の結果（終わっていなければ DomainError）。科目ごとの得点の科目は subjectOf で決める
   * （追加した問題は ID に科目が無いので、問題から探す subjectLookup を渡す。PR 35）
   */
  result(subjectOf: SubjectLookup = QuestionId.subjectOf): MockExamResult {
    const outcomes = this.requireOutcomes();
    const subjectAt = this.questionIds.map((id) => subjectOf(id));
    const bySubject = SUBJECT_CODES.map((subject) => {
      const indexes = subjectAt.flatMap((s, i) => (s === subject ? [i] : []));
      return { subject, total: indexes.length, correct: indexes.filter((i) => outcomes[i] === 'correct').length };
    }).filter((score) => score.total > 0);
    return {
      total: outcomes.length,
      correct: outcomes.filter((o) => o === 'correct').length,
      wrong: outcomes.filter((o) => o === 'wrong').length,
      unanswered: outcomes.filter((o) => o === 'unanswered').length,
      bySubject,
      usedMs: this.finishedAt!.getTime() - this.startedAt.getTime(),
    };
  }

  /**
   * 学習記録に入れる回答（design.md 8.2: 選んだ問題だけ。未回答は入れない）。答えた日時は終わった時刻、所要時間は表示していた時間。
   * 回答の ID は模試の ID と番号から決める（終了の保存をやり直しても回答が2重にならない）。終わっていなければ DomainError
   */
  toAnswers(questions: ReadonlyMap<QuestionId, Question>): Answer[] {
    const outcomes = this.requireOutcomes();
    return this.questionIds.flatMap((id, i) => {
      const key = this.selections[i] ?? null;
      const question = questions.get(id);
      if (key === null || question === undefined || outcomes[i] === 'unanswered') return [];
      return [
        Answer.create({
          id: mockAnswerId(this.id, i),
          question,
          chosenKey: key,
          now: this.finishedAt!,
          elapsedMs: this.timeSpentMs[i] ?? 0,
          mode: 'mock',
          sessionId: this.id,
        }),
      ];
    });
  }

  toSnapshot(): MockExamSnapshot {
    return {
      id: this.id,
      preset: this.preset,
      questionIds: [...this.questionIds],
      choiceOrders: [...this.choiceOrders],
      selections: [...this.selections],
      flagged: [...this.flagged],
      timeSpentMs: [...this.timeSpentMs],
      position: this.position,
      startedAt: new Date(this.startedAt.getTime()),
      updatedAt: new Date(this.updatedAt.getTime()),
      finishedAt: this.finishedAt === null ? null : new Date(this.finishedAt.getTime()),
      outcomes: this.outcomes === null ? null : [...this.outcomes],
    };
  }

  private assertOpen(now: Date): void {
    if (this.isFinished()) throw new DomainError('終わった模試です');
    if (this.isTimeUp(now)) throw new DomainError('模試の時間が終わっています');
  }

  private requireOutcomes(): readonly MockExamOutcome[] {
    if (this.outcomes === null) throw new DomainError('まだ終わっていない模試です');
    return this.outcomes;
  }

  private addTimeSpent(elapsedMs: number): number[] {
    return this.timeSpentMs.map((ms, i) => (i === this.position ? ms + elapsedToAdd(elapsedMs) : ms));
  }

  private replaceAt<T>(list: readonly T[], value: T): T[] {
    return list.map((item, i) => (i === this.position ? value : item));
  }

  private with(changes: Partial<MockExamSnapshot>): MockExam {
    return MockExam.restore({ ...this.toSnapshot(), ...changes });
  }
}

/** 模試の回答の ID（`<模試の ID>:<番号（1から）>`） */
export function mockAnswerId(examId: string, index: number): string {
  return `${examId}:${index + 1}`;
}
