import { QuestionId } from '../question/QuestionId';
import { ValidationError } from '../shared/errors';

export interface BookmarkSnapshot {
  readonly questionId: QuestionId;
  readonly bookmarked: boolean;
  readonly updatedAt: Date;
}

/**
 * 気になる問題の印（☆。design.md 2.4）。外したときも消さずに bookmarked: false で残す
 * （将来の同期で「後から外した」が分かるように。updatedAt の後勝ちで合わせられる。8.3）
 */
export class Bookmark {
  private constructor(
    readonly questionId: QuestionId,
    readonly bookmarked: boolean,
    readonly updatedAt: Date,
  ) {}

  /** 印を付ける・外す（いまの時刻で） */
  static create(questionId: QuestionId, bookmarked: boolean, now: Date): Bookmark {
    return Bookmark.restore({ questionId, bookmarked, updatedAt: now });
  }

  /** 保存した形から（検証する。合わなければ ValidationError） */
  static restore(snapshot: BookmarkSnapshot): Bookmark {
    if (typeof snapshot.bookmarked !== 'boolean') throw new ValidationError('bookmarked', '印が真偽値ではありません');
    if (!(snapshot.updatedAt instanceof Date) || Number.isNaN(snapshot.updatedAt.getTime())) {
      throw new ValidationError('updatedAt', 'updatedAt が日時ではありません');
    }
    return new Bookmark(QuestionId.parse(snapshot.questionId), snapshot.bookmarked, new Date(snapshot.updatedAt.getTime()));
  }

  toSnapshot(): BookmarkSnapshot {
    return { questionId: this.questionId, bookmarked: this.bookmarked, updatedAt: new Date(this.updatedAt.getTime()) };
  }
}
