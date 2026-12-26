import type { Answer } from '../../domain/learning/Answer';
import type { AnswerMark } from '../../domain/learning/AnswerMark';
import type { Bookmark } from '../../domain/learning/Bookmark';
import type { CertificationCode } from '../../domain/question/Certification';
import { UserFacingError } from '../errors';
import type { Settings } from '../settings/SettingsStore';

/** バックアップに入れる設定（端末の表示と演習の好みだけ。前回の出題条件は入れない。design.md 3.7） */
export type BackupSettings = Pick<Settings, 'shuffleChoices' | 'fontSize' | 'examDate'>;

/**
 * バックアップの中身（design.md 3.7）。学習記録（回答・ブックマーク・「自信なし」の印）と設定だけで、**問題（教材の中身）は入れない**。
 * 問題は回答・ブックマーク・印の中の ID（`GK02-0003`）で参照する。演習（途中のセッション）も入れない
 */
export interface BackupContents {
  /** どの資格の記録か（PR 35 で足した。無い前のファイルは G検定として読む） */
  readonly certification: CertificationCode;
  readonly answers: readonly Answer[];
  readonly bookmarks: readonly Bookmark[];
  /** 版2で足した（PR 20）。版1のファイルには無く、空として読む */
  readonly answerMarks: readonly AnswerMark[];
  readonly settings: BackupSettings;
}

export interface BackupFile extends BackupContents {
  readonly exportedAt: Date;
}

/** 読み込めなかった理由（壊れている・新しいアプリで書き出した・このアプリのファイルではない・いま選んでいる資格と違う資格の記録） */
export type BackupProblem = 'corrupt' | 'newer' | 'other-app' | 'other-certification';

const PROBLEM_MESSAGES: Readonly<Record<BackupProblem, string>> = {
  corrupt: 'バックアップファイルを読み込めませんでした。ファイルが壊れているか、形式が違います',
  newer: '新しいバージョンのアプリで書き出したファイルです。アプリを再読み込みして新しくしてから、もう一度読み込んでください',
  'other-app': 'このアプリのバックアップファイルではありません',
  'other-certification': 'いま選んでいる資格と違う資格のバックアップです。ホームの［資格］で切り替えてから、もう一度読み込んでください',
};

/** バックアップファイルを読み込めなかった。データは何も変えていない（mochimono-check の BackupImportError に理由を足した） */
export class BackupImportError extends UserFacingError {
  constructor(
    readonly problem: BackupProblem,
    options?: { cause?: unknown },
  ) {
    super(PROBLEM_MESSAGES[problem], options);
  }
}

/**
 * バックアップの中身と JSON の相互変換（design.md 3.7）。形式・移行・検証はこの裏に置き、実装
 * （infrastructure/backup/JsonBackupSerializer。IndexedDB のレコードと同じ移行を使う）を composition.ts で渡す
 * （application から infrastructure を import しないため。mochimono-check の ChecklistSerializer と同じ）
 */
export interface BackupSerializer {
  serialize(contents: BackupContents, exportedAt: Date): string;
  /** 移行・検証して返す。1件でも不正なら BackupImportError（理由つき） */
  deserialize(json: string): BackupFile;
}
