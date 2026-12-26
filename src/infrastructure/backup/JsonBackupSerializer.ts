import { BackupImportError, type BackupContents, type BackupFile, type BackupSerializer, type BackupSettings } from '../../application/backup/BackupSerializer';
import { FONT_SIZES, type FontSize } from '../../application/settings/SettingsStore';
import type { Answer } from '../../domain/learning/Answer';
import type { AnswerMark } from '../../domain/learning/AnswerMark';
import type { Bookmark } from '../../domain/learning/Bookmark';
import { DEFAULT_CERTIFICATION, isCertificationCode, type CertificationCode } from '../../domain/question/Certification';
import { DB_VERSION } from '../indexeddb/database';
import { answerFromRecord, answerToRecord, type AnswerRecord } from '../serialization/AnswerMapper';
import { answerMarkFromRecord, answerMarkToRecord, type AnswerMarkRecord } from '../serialization/AnswerMarkMapper';
import { bookmarkFromRecord, bookmarkToRecord, type BookmarkRecord } from '../serialization/BookmarkMapper';
import { CorruptDataError } from '../serialization/errors';
import { isRecord, parseDate, requireArray, requireBoolean } from '../serialization/fieldReaders';
import { migrateRecord, RECORD_MIGRATIONS, type RecordMigrations } from '../serialization/migrations';
import { examDateFromRaw } from '../settings/LocalSettingsStore';

/** 「自信なし」の印（answerMarks）を入れ始めた版 */
const ANSWER_MARKS_SINCE = 2;

/** バックアップファイルの app（ほかのアプリ（同じドメインの mochimono-check など）のファイルを読まないように） */
export const BACKUP_APP = 'g-kentei-study';

/** バックアップファイルの形（design.md 3.7）。schemaVersion は IndexedDB の版と同じ（レコードの形が同じなので） */
export interface BackupRoot {
  readonly app: typeof BACKUP_APP;
  readonly schemaVersion: number;
  /** 資格（PR 35 で足した。前のファイルには無い。無ければ G検定） */
  readonly certification: CertificationCode;
  readonly exportedAt: string;
  readonly answers: readonly AnswerRecord[];
  readonly bookmarks: readonly BookmarkRecord[];
  /** 「自信なし」の印（版2で足した。PR 20）。版1のファイルには無い */
  readonly answerMarks: readonly AnswerMarkRecord[];
  /** examDate は "YYYY-MM-DD" か null（PR 11 の版で書き出したファイルには無い。無ければ試験日なしとして読む） */
  readonly settings: { readonly shuffleChoices: boolean; readonly fontSize: string; readonly examDate: string | null };
}

const isFontSize = (value: unknown): value is FontSize => typeof value === 'string' && (FONT_SIZES as readonly string[]).includes(value);

/**
 * バックアップの JSON（design.md 3.7）。回答・ブックマーク・印は IndexedDB と同じレコードの形で、
 * 古い版のファイルは IndexedDB と同じレコードの移行（migrations.ts）で読む（design.md 3.4）。1件でも不正なら全体を読まない
 */
export class JsonBackupSerializer implements BackupSerializer {
  /** 版と移行はテストのときだけ差し替える（既定は IndexedDB と同じ） */
  constructor(
    private readonly currentVersion: number = DB_VERSION,
    private readonly migrations: RecordMigrations = RECORD_MIGRATIONS,
  ) {}

  serialize(contents: BackupContents, exportedAt: Date): string {
    const root: BackupRoot = {
      app: BACKUP_APP,
      schemaVersion: this.currentVersion,
      certification: contents.certification,
      exportedAt: exportedAt.toISOString(),
      answers: contents.answers.map(answerToRecord),
      bookmarks: contents.bookmarks.map(bookmarkToRecord),
      answerMarks: contents.answerMarks.map(answerMarkToRecord),
      settings: {
        shuffleChoices: contents.settings.shuffleChoices,
        fontSize: contents.settings.fontSize,
        examDate: contents.settings.examDate?.toString() ?? null,
      },
    };
    return JSON.stringify(root, null, 2);
  }

  deserialize(json: string): BackupFile {
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch (e) {
      throw new BackupImportError('corrupt', { cause: e });
    }
    if (!isRecord(raw)) throw new BackupImportError('corrupt', { cause: new CorruptDataError('バックアップの形式が不正です') });
    if (raw.app !== BACKUP_APP) throw new BackupImportError('other-app');
    const version = raw.schemaVersion;
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
      throw new BackupImportError('corrupt', { cause: new CorruptDataError(`schemaVersion が不正です（${String(version)}）`) });
    }
    if (version > this.currentVersion) throw new BackupImportError('newer');
    try {
      return this.read(raw, version);
    } catch (e) {
      throw new BackupImportError('corrupt', { cause: e });
    }
  }

  private read(root: Record<string, unknown>, version: number): BackupFile {
    const certification = root.certification ?? DEFAULT_CERTIFICATION;
    if (!isCertificationCode(certification)) throw new CorruptDataError('資格（certification）が不正です');
    const exportedAt = parseDate(root, 'exportedAt', 'backup');
    const answers = requireArray(root, 'answers', 'backup').map((raw, i): Answer => {
      try {
        return answerFromRecord(migrateRecord('answers', raw, version, this.currentVersion, this.migrations));
      } catch (e) {
        throw new CorruptDataError(`answers[${i}] が不正です`, { cause: e });
      }
    });
    if (new Set(answers.map((a) => a.id)).size !== answers.length) throw new CorruptDataError('回答の ID が重複しています');
    const bookmarks = requireArray(root, 'bookmarks', 'backup').map((raw, i): Bookmark => {
      try {
        return bookmarkFromRecord(migrateRecord('bookmarks', raw, version, this.currentVersion, this.migrations));
      } catch (e) {
        throw new CorruptDataError(`bookmarks[${i}] が不正です`, { cause: e });
      }
    });
    if (new Set(bookmarks.map((b) => b.questionId)).size !== bookmarks.length) throw new CorruptDataError('ブックマークの問題 ID が重複しています');
    // 版1のファイル（PR 20 より前に書き出したもの）には印が無い。印の無い回答は自信ありとして読む
    const answerMarks =
      version < ANSWER_MARKS_SINCE
        ? []
        : requireArray(root, 'answerMarks', 'backup').map((raw, i): AnswerMark => {
            try {
              return answerMarkFromRecord(migrateRecord('answerMarks', raw, version, this.currentVersion, this.migrations));
            } catch (e) {
              throw new CorruptDataError(`answerMarks[${i}] が不正です`, { cause: e });
            }
          });
    if (new Set(answerMarks.map((m) => m.answerId)).size !== answerMarks.length) throw new CorruptDataError('印の回答 ID が重複しています');
    return { certification, exportedAt, answers, bookmarks, answerMarks, settings: this.readSettings(root.settings, version) };
  }

  private readSettings(raw: unknown, version: number): BackupSettings {
    const settings = migrateRecord('settings', raw, version, this.currentVersion, this.migrations);
    const shuffleChoices = requireBoolean(settings, 'shuffleChoices', 'backup.settings');
    const fontSize = settings.fontSize;
    if (!isFontSize(fontSize)) throw new CorruptDataError('backup.settings.fontSize が不正です');
    // 試験日は PR 12 で足した（同じ schemaVersion の前のファイルには無い）。無ければ試験日なし
    const examDate = settings.examDate === undefined || settings.examDate === null ? null : examDateFromRaw(settings.examDate);
    if (examDate === null && settings.examDate !== undefined && settings.examDate !== null) {
      throw new CorruptDataError('backup.settings.examDate が不正です');
    }
    return { shuffleChoices, fontSize, examDate };
  }
}
