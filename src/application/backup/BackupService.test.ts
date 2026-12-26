import { describe, expect, it, vi } from 'vitest';
import { AnswerMark } from '../../domain/learning/AnswerMark';
import { Bookmark } from '../../domain/learning/Bookmark';
import { IntervalReviewPolicy } from '../../domain/learning/ReviewPolicy';
import { quizCriteria } from '../../domain/quiz/QuizCriteria';
import { LocalDate } from '../../domain/shared/LocalDate';
import { JsonBackupSerializer } from '../../infrastructure/backup/JsonBackupSerializer';
import { InMemoryLearningRecordRepository } from '../../infrastructure/repository/InMemoryLearningRecordRepository';
import { InMemoryQuestionRepository } from '../../infrastructure/repository/InMemoryQuestionRepository';
import { answerTo } from '../../testing/answers';
import { FixedClock } from '../../testing/fakes';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { InMemorySettingsStore } from '../../testing/InMemorySettingsStore';
import { LearningService } from '../learning/LearningService';
import { SerialExecutor } from '../SerialExecutor';
import { BackupImportError } from './BackupSerializer';
import { BackupService, backupFileName } from './BackupService';

const q1 = fictionalQuestionModel('GK01', 1);
const q2 = fictionalQuestionModel('GK02', 2);

async function setup(records = new InMemoryLearningRecordRepository(), serial = new SerialExecutor()) {
  // 日本時間 2026-12-17 21:05
  const clock = new FixedClock(new Date('2026-12-17T12:05:00.000Z'));
  const settings = new InMemorySettingsStore({ shuffleChoices: false, fontSize: 'large', examDate: LocalDate.of(2027, 3, 1) });
  const backup = new BackupService(records, settings, clock, new JsonBackupSerializer(), serial);
  await records.addAnswer(answerTo(q1, { at: '2026-12-16T03:00:00.000Z', id: 'a-1', correct: false }));
  await records.addAnswer(answerTo(q1, { at: '2026-12-17T03:00:00.000Z', id: 'a-2' }));
  await records.saveBookmark(Bookmark.create(q1.id, true, new Date('2026-12-16T04:00:00.000Z')));
  await records.saveBookmark(Bookmark.create(q2.id, false, new Date('2026-12-16T05:00:00.000Z')));
  await records.saveAnswerMark(AnswerMark.create({ answerId: 'a-2', questionId: q1.id, unsure: true, now: new Date('2026-12-17T03:00:01.000Z') }));
  return { records, settings, clock, backup };
}

async function snapshots(records: InMemoryLearningRecordRepository) {
  return {
    answers: (await records.findAnswers()).map((a) => a.toSnapshot()),
    bookmarks: (await records.findBookmarks()).map((b) => b.toSnapshot()),
    answerMarks: (await records.findAnswerMarks()).map((m) => m.toSnapshot()),
  };
}

describe('BackupService', () => {
  it('ファイル名は g-kentei-study-backup-YYYYMMDD-HHmm.json（端末のローカルの日時）', async () => {
    const { backup } = await setup();
    expect((await backup.exportAll()).fileName).toBe('g-kentei-study-backup-20261217-2105.json');
    // UTC では前の日でも日本時間の日付にする
    expect(backupFileName(new Date('2026-01-01T15:04:00.000Z'))).toBe('g-kentei-study-backup-20260102-0004.json');
  });

  it('書き出しは学習記録と設定（シャッフル・文字の大きさ・試験日）。数は付いているブックマークだけを数える', async () => {
    const { backup } = await setup();
    const { json, summary } = await backup.exportAll();
    const root = JSON.parse(json);
    expect(root.answers.map((a: { id: string }) => a.id)).toEqual(['a-1', 'a-2']);
    expect(root.bookmarks).toHaveLength(2);
    expect(root.answerMarks.map((m: { answerId: string }) => m.answerId)).toEqual(['a-2']);
    expect(root.settings).toEqual({ shuffleChoices: false, fontSize: 'large', examDate: '2027-03-01' });
    expect(summary).toEqual({ exportedAt: new Date('2026-12-17T12:05:00.000Z'), answerCount: 2, bookmarkCount: 1 });
  });

  it('書き出した日時を残す（バックアップには入れず、読み込んでも端末の値のまま）', async () => {
    const { backup, settings } = await setup();
    const { json, summary } = await backup.exportAll();
    expect(JSON.parse(json).settings).not.toHaveProperty('lastBackupAt');
    backup.recordExported(summary.exportedAt);
    expect(settings.get().lastBackupAt).toEqual(new Date('2026-12-17T12:05:00.000Z'));
    await backup.importReplacingAll(json);
    expect(settings.get().lastBackupAt).toEqual(new Date('2026-12-17T12:05:00.000Z'));
  });

  it('reminder: 一度も書き出していなければ最初に答えた日から7日で知らせ、書き出したら知らせない', async () => {
    const { backup } = await setup();
    // 最初の回答は日本時間 12/16
    expect(await backup.reminder(LocalDate.of(2026, 12, 22))).toBeNull();
    expect(await backup.reminder(LocalDate.of(2026, 12, 23))).toEqual({ kind: 'never', days: 7 });
    backup.recordExported(new Date('2026-12-17T12:05:00.000Z'));
    expect(await backup.reminder(LocalDate.of(2026, 12, 30))).toBeNull();
  });

  it('reminder: 回答が無ければ知らせない', async () => {
    const backup = new BackupService(new InMemoryLearningRecordRepository(), new InMemorySettingsStore(), new FixedClock(new Date()), new JsonBackupSerializer(), new SerialExecutor());
    expect(await backup.reminder(LocalDate.of(2027, 1, 30))).toBeNull();
  });

  it('前回の出題条件は書き出さない（分野の大分類の名前も入らない）', async () => {
    const { backup, settings } = await setup();
    const withCategory = quizCriteria({
      subjects: [],
      difficulties: [],
      status: 'unanswered',
      order: 'sequential',
      limit: 10,
      categories: [{ subject: q1.subject, major: q1.majorCategory }],
    });
    settings.update({ lastCriteria: withCategory });
    const { json } = await backup.exportAll();
    expect(JSON.parse(json).settings).not.toHaveProperty('lastCriteria');
    expect(json).not.toContain(q1.majorCategory);
  });

  it('書き出し → 記録が変わる → 読み込みで、書き出したときに戻る（全置き換え）', async () => {
    const { backup, records, settings } = await setup();
    const before = await snapshots(records);
    const { json } = await backup.exportAll();

    await records.addAnswer(answerTo(q2, { at: '2026-12-18T03:00:00.000Z', id: 'a-3' }));
    await records.saveBookmark(Bookmark.create(q1.id, false, new Date('2026-12-18T04:00:00.000Z')));
    await records.saveAnswerMark(AnswerMark.create({ answerId: 'a-2', questionId: q1.id, unsure: false, now: new Date('2026-12-18T05:00:00.000Z') }));
    settings.update({ shuffleChoices: true, fontSize: 'standard', examDate: null, lastCriteria: null });

    expect(await backup.importReplacingAll(json)).toEqual({ exportedAt: new Date('2026-12-17T12:05:00.000Z'), answerCount: 2, bookmarkCount: 1 });
    expect(await snapshots(records)).toEqual(before);
    expect(settings.get()).toMatchObject({ shuffleChoices: false, fontSize: 'large', examDate: LocalDate.of(2027, 3, 1) });
  });

  it('読み込む前に中身の数を確かめられる（何も変えない）', async () => {
    const { backup, records } = await setup();
    const { json } = await backup.exportAll();
    await records.replaceAll({ answers: [], bookmarks: [], answerMarks: [] });
    expect(backup.inspect(json)).toEqual({ exportedAt: new Date('2026-12-17T12:05:00.000Z'), answerCount: 2, bookmarkCount: 1 });
    expect(await records.findAnswers()).toEqual([]);
  });

  it.each([
    ['JSON でない', '{', 'corrupt'],
    ['ほかのアプリのファイル', JSON.stringify({ schemaVersion: 7, checklists: [] }), 'other-app'],
    ['新しい版のファイル', JSON.stringify({ app: 'g-kentei-study', schemaVersion: 99 }), 'newer'],
  ])('%s なら何も変えずに BackupImportError（理由つき）', async (_label, json, problem) => {
    const { backup, records, settings } = await setup();
    const before = await snapshots(records);
    const settingsBefore = settings.get();
    const replaceAll = vi.spyOn(records, 'replaceAll');
    const error = await backup.importReplacingAll(json).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BackupImportError);
    expect((error as BackupImportError).problem).toBe(problem);
    expect(() => backup.inspect(json)).toThrow(BackupImportError);
    expect(replaceAll).not.toHaveBeenCalled();
    expect(await snapshots(records)).toEqual(before);
    expect(settings.get()).toBe(settingsBefore);
  });

  it('1件でも不正な回答があれば何も変えない', async () => {
    const { backup, records } = await setup();
    const before = await snapshots(records);
    const root = JSON.parse((await backup.exportAll()).json);
    root.answers[1].elapsedMs = -1;
    await expect(backup.importReplacingAll(JSON.stringify(root))).rejects.toBeInstanceOf(BackupImportError);
    expect(await snapshots(records)).toEqual(before);
  });

  it('画面に出す文言には教材の文も中身も入らない（理由ごとの決まった文）', async () => {
    const { backup } = await setup();
    const error = (await backup.importReplacingAll('{"app": "g-kentei-study", "schemaVersion": 1}').catch((e: unknown) => e)) as BackupImportError;
    expect(error.message).toBe('バックアップファイルを読み込めませんでした。ファイルが壊れているか、形式が違います');
  });

  describe('ほかの変更操作との順序（SerialExecutor を共有）', () => {
    /** ブックマークの保存を gate が開くまで止められるリポジトリ（保存の途中で読み込みが始まった場面を作る） */
    class GatedRepository extends InMemoryLearningRecordRepository {
      gate: Promise<void> | null = null;
      override async saveBookmark(bookmark: Bookmark) {
        if (this.gate) await this.gate;
        return super.saveBookmark(bookmark);
      }
    }

    async function restoreWhileSaving(shared: boolean) {
      const records = new GatedRepository();
      const serial = new SerialExecutor();
      const { backup, clock } = await setup(records, shared ? serial : new SerialExecutor());
      const learning = new LearningService(new InMemoryQuestionRepository(), records, clock, serial, new IntervalReviewPolicy([1]));
      const { json } = await backup.exportAll();
      let open!: () => void;
      records.gate = new Promise<void>((resolve) => (open = resolve));
      const saving = learning.setBookmark(q2.id, true);
      const restoring = backup.importReplacingAll(json);
      await Promise.resolve();
      open();
      await Promise.all([saving, restoring]);
      return (await records.findBookmarks()).find((b) => b.questionId === q2.id)!.bookmarked;
    }

    it('実行中の保存が終わってから置き換えるので、読み込んだ内容が残る', async () => {
      expect(await restoreWhileSaving(true)).toBe(false);
    });

    it('（参考）共有しないと、保存が置き換えの後に書かれて読み込んだ内容を上書きしてしまう', async () => {
      expect(await restoreWhileSaving(false)).toBe(true);
    });
  });
});

describe('資格ごとのバックアップ（PR 35）', () => {
  it('ファイル名と中身に資格を入れ、違う資格のファイルは何も変えずに断る', async () => {
    const { backup: gk, records } = await setup();
    const sgRecords = new InMemoryLearningRecordRepository();
    const sg = new BackupService(sgRecords, new InMemorySettingsStore(), new FixedClock(new Date('2026-12-17T12:05:00.000Z')), new JsonBackupSerializer(), new SerialExecutor(), 'sg');
    const exported = await sg.exportAll();
    expect(exported.fileName).toBe('g-kentei-study-backup-sg-20261217-2105.json');
    expect(JSON.parse(exported.json).certification).toBe('sg');
    const before = await snapshots(records);
    await expect(gk.importReplacingAll(exported.json)).rejects.toMatchObject({ problem: 'other-certification' });
    expect(await snapshots(records)).toEqual(before);
    await expect(sg.importReplacingAll((await gk.exportAll()).json)).rejects.toMatchObject({ problem: 'other-certification' });
    expect(await sgRecords.findAnswers()).toEqual([]);
  });
});
