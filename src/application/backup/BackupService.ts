import { BACKUP_REMINDER_AFTER_DAYS } from '../../config/backup';
import { backupReminder, type BackupReminder } from '../../domain/learning/BackupReminder';
import type { LearningRecordRepository } from '../../domain/learning/LearningRecordRepository';
import type { CertificationCode } from '../../domain/question/Certification';
import type { Clock } from '../../domain/shared/Clock';
import type { LocalDate } from '../../domain/shared/LocalDate';
import type { SerialExecutor } from '../SerialExecutor';
import type { SettingsStore } from '../settings/SettingsStore';
import { BackupImportError, type BackupFile, type BackupSerializer } from './BackupSerializer';

const pad2 = (n: number) => String(n).padStart(2, '0');

/** g-kentei-study-backup-YYYYMMDD-HHmm.json（端末のローカルの日時。G検定のほかは資格も入れる。design.md 3.7） */
export function backupFileName(now: Date, certification: CertificationCode = 'g-kentei'): string {
  const date = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
  const time = `${pad2(now.getHours())}${pad2(now.getMinutes())}`;
  return `g-kentei-study-backup-${certification === 'g-kentei' ? '' : `${certification}-`}${date}-${time}.json`;
}

/** バックアップの中身の数（確認ダイアログ・結果の知らせに出す） */
export interface BackupSummary {
  readonly exportedAt: Date;
  readonly answerCount: number;
  /** 付いているブックマークの数（外したものは数えない） */
  readonly bookmarkCount: number;
}

function summaryOf(file: BackupFile): BackupSummary {
  return {
    exportedAt: file.exportedAt,
    answerCount: file.answers.length,
    bookmarkCount: file.bookmarks.filter((b) => b.bookmarked).length,
  };
}

/**
 * バックアップの書き出しと読み込み（design.md 2.8・3.7。mochimono-check の BackupService と同じ形）。
 * 読み込みは検証してからの全置き換えで、1件でも不正なら何も変えない。
 * 置き換えはほかの変更操作と共有の SerialExecutor で行う（実行中の回答の保存が、置き換えた後に書かれないように）
 */
export class BackupService {
  constructor(
    private readonly records: LearningRecordRepository,
    private readonly settings: SettingsStore,
    private readonly clock: Clock,
    private readonly serializer: BackupSerializer,
    private readonly serial: SerialExecutor,
    /** いま選んでいる資格（書き出すのはこの資格の記録だけ。違う資格のファイルは読み込まない。PR 35） */
    private readonly certification: CertificationCode = 'g-kentei',
  ) {}

  /** 学習記録と設定を JSON にする（問題は入れない） */
  async exportAll(): Promise<{ fileName: string; json: string; summary: BackupSummary }> {
    const now = this.clock.now();
    const [answers, bookmarks, answerMarks] = await Promise.all([this.records.findAnswers(), this.records.findBookmarks(), this.records.findAnswerMarks()]);
    const { shuffleChoices, fontSize, examDate } = this.settings.get();
    const contents = { certification: this.certification, answers, bookmarks, answerMarks, settings: { shuffleChoices, fontSize, examDate } };
    return { fileName: backupFileName(now, this.certification), json: this.serializer.serialize(contents, now), summary: summaryOf({ ...contents, exportedAt: now }) };
  }

  /**
   * 書き出したファイルを保存できた（共有シートで渡した・ダウンロードした）ことを残す（ホームの知らせ。PR 18）。
   * 日時は書き出した中身の日時（summary.exportedAt）。端末ごとの設定で、バックアップには入れない
   */
  recordExported(exportedAt: Date): void {
    this.settings.update({ lastBackupAt: exportedAt });
  }

  /**
   * ホームのバックアップの知らせ（design.md 2.4 BackupReminder。PR 18）。今日は画面（useNow）から受け取る。
   * 知らせなくてよければ null
   */
  async reminder(today: LocalDate): Promise<BackupReminder | null> {
    const answers = await this.records.findAnswers();
    let first: Date | null = null;
    let latest: Date | null = null;
    for (const { answeredAt } of answers) {
      if (first === null || answeredAt < first) first = answeredAt;
      if (latest === null || answeredAt > latest) latest = answeredAt;
    }
    return backupReminder({
      lastBackupAt: this.settings.get().lastBackupAt,
      firstAnsweredAt: first,
      latestAnsweredAt: latest,
      today,
      afterDays: BACKUP_REMINDER_AFTER_DAYS,
    });
  }

  /** 読み込む前の確認（中身の数）。読めなければ BackupImportError で、何も変えない */
  inspect(json: string): BackupSummary {
    return summaryOf(this.parse(json));
  }

  /** 検証してから、回答・ブックマーク・印をすべて置き換え、設定を戻す。読めなければ BackupImportError で、何も変えない */
  async importReplacingAll(json: string): Promise<BackupSummary> {
    const file = this.parse(json);
    await this.serial.run(async () => {
      await this.records.replaceAll({ answers: file.answers, bookmarks: file.bookmarks, answerMarks: file.answerMarks });
      this.settings.update(file.settings);
    });
    return summaryOf(file);
  }

  private parse(json: string): BackupFile {
    let file: BackupFile;
    try {
      file = this.serializer.deserialize(json);
    } catch (e) {
      if (e instanceof BackupImportError) throw e;
      throw new BackupImportError('corrupt', { cause: e });
    }
    if (file.certification !== this.certification) throw new BackupImportError('other-certification');
    return file;
  }
}
