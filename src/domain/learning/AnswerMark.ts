import { QuestionId } from '../question/QuestionId';
import { ValidationError } from '../shared/errors';

export interface AnswerMarkSnapshot {
  /** 印を付けた回答の ID */
  readonly answerId: string;
  /** その回答の問題（問題ごとにまとめるため） */
  readonly questionId: QuestionId;
  readonly unsure: boolean;
  readonly updatedAt: Date;
}

/**
 * 回答に付ける「自信なし」の印（design.md 2.4。PR 20）。回答は書き換えないので、印は回答とは別に回答ごとに1つ持つ。
 * 外したときも消さずに unsure: false で残す（ブックマークと同じ。updatedAt の後勝ちで合わせられる）
 */
export class AnswerMark {
  private constructor(
    readonly answerId: string,
    readonly questionId: QuestionId,
    readonly unsure: boolean,
    readonly updatedAt: Date,
  ) {}

  /** 印を付ける・外す（いまの時刻で） */
  static create(params: { answerId: string; questionId: QuestionId; unsure: boolean; now: Date }): AnswerMark {
    return AnswerMark.restore({ answerId: params.answerId, questionId: params.questionId, unsure: params.unsure, updatedAt: params.now });
  }

  /** 保存した形から（検証する。合わなければ ValidationError） */
  static restore(snapshot: AnswerMarkSnapshot): AnswerMark {
    if (typeof snapshot.answerId !== 'string' || snapshot.answerId.trim() === '') throw new ValidationError('answerId', '回答の ID が空です');
    if (typeof snapshot.unsure !== 'boolean') throw new ValidationError('unsure', '印が真偽値ではありません');
    if (!(snapshot.updatedAt instanceof Date) || Number.isNaN(snapshot.updatedAt.getTime())) {
      throw new ValidationError('updatedAt', 'updatedAt が日時ではありません');
    }
    return new AnswerMark(snapshot.answerId, QuestionId.parse(snapshot.questionId), snapshot.unsure, new Date(snapshot.updatedAt.getTime()));
  }

  toSnapshot(): AnswerMarkSnapshot {
    return { answerId: this.answerId, questionId: this.questionId, unsure: this.unsure, updatedAt: new Date(this.updatedAt.getTime()) };
  }
}

/** 同じ回答の印が2つあれば、後から更新したもの（同じ時刻なら後ろのもの） */
export function latestMarks(marks: readonly AnswerMark[]): Map<string, AnswerMark> {
  const latest = new Map<string, AnswerMark>();
  for (const mark of marks) {
    const current = latest.get(mark.answerId);
    if (current === undefined || current.updatedAt.getTime() <= mark.updatedAt.getTime()) latest.set(mark.answerId, mark);
  }
  return latest;
}
