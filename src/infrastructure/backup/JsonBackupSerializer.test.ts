import { describe, expect, it } from 'vitest';
import { BackupImportError, type BackupContents, type BackupProblem } from '../../application/backup/BackupSerializer';
import { AnswerMark } from '../../domain/learning/AnswerMark';
import { Bookmark } from '../../domain/learning/Bookmark';
import { LocalDate } from '../../domain/shared/LocalDate';
import { answerTo } from '../../testing/answers';
import { fictionalQuestionModel } from '../../testing/fictionalTextbook';
import { BACKUP_APP, JsonBackupSerializer } from './JsonBackupSerializer';

const q1 = fictionalQuestionModel('GK01', 1);
const q2 = fictionalQuestionModel('GK04', 12);
const EXPORTED_AT = new Date('2026-12-17T12:00:00.000Z');

function contents(): BackupContents {
  return {
    certification: 'g-kentei',
    answers: [
      answerTo(q1, { at: '2026-12-16T03:00:00.000Z', id: 'a-1', correct: false, sessionId: 's-1' }),
      answerTo(q2, { at: '2026-12-17T03:00:00.000Z', id: 'a-2', mode: 'mock' }),
    ],
    bookmarks: [Bookmark.create(q1.id, true, new Date('2026-12-16T04:00:00.000Z')), Bookmark.create(q2.id, false, new Date('2026-12-17T04:00:00.000Z'))],
    answerMarks: [AnswerMark.create({ answerId: 'a-2', questionId: q2.id, unsure: true, now: new Date('2026-12-17T03:01:00.000Z') })],
    settings: { shuffleChoices: false, fontSize: 'xlarge', examDate: LocalDate.of(2027, 3, 1) },
  };
}

const serializer = new JsonBackupSerializer();
const exported = () => JSON.parse(serializer.serialize(contents(), EXPORTED_AT)) as Record<string, unknown> & {
  answers: Record<string, unknown>[];
  bookmarks: Record<string, unknown>[];
  answerMarks: Record<string, unknown>[];
  settings: Record<string, unknown>;
};

/** key を除いた写し */
function without(root: Record<string, unknown>, key: string): Record<string, unknown> {
  const copy = { ...root };
  delete copy[key];
  return copy;
}

function problemOf(json: string): BackupProblem | 'none' {
  try {
    serializer.deserialize(json);
    return 'none';
  } catch (e) {
    if (e instanceof BackupImportError) return e.problem;
    throw e;
  }
}

describe('JsonBackupSerializer', () => {
  it('書き出しは設計どおりの形（app・schemaVersion・exportedAt・回答・ブックマーク・印・設定）', () => {
    const root = exported();
    expect(Object.keys(root).sort()).toEqual(['answerMarks', 'answers', 'app', 'bookmarks', 'certification', 'exportedAt', 'schemaVersion', 'settings']);
    expect(root.app).toBe(BACKUP_APP);
    expect(root.schemaVersion).toBe(3);
    expect(root.exportedAt).toBe('2026-12-17T12:00:00.000Z');
    expect(root.answers[0]).toEqual({
      id: 'a-1',
      questionId: 'GK01-0001',
      chosenKey: expect.any(String),
      isCorrect: false,
      answeredAt: '2026-12-16T03:00:00.000Z',
      elapsedMs: 30_000,
      mode: 'practice',
      sessionId: 's-1',
    });
    expect(root.bookmarks[1]).toEqual({ questionId: 'GK04-0012', bookmarked: false, updatedAt: '2026-12-17T04:00:00.000Z' });
    expect(root.answerMarks).toEqual([{ answerId: 'a-2', questionId: 'GK04-0012', unsure: true, updatedAt: '2026-12-17T03:01:00.000Z' }]);
    expect(root.settings).toEqual({ shuffleChoices: false, fontSize: 'xlarge', examDate: '2027-03-01' });
  });

  it('書き出しに教材の中身（問題の文・選択肢・解説・分類）が入っていない', () => {
    const json = serializer.serialize(contents(), EXPORTED_AT);
    const questionFields = ['stem', 'choices', 'text', 'explanation', 'overallExplanation', 'majorCategory', 'minorCategory', 'syllabusNote', 'reference', 'source'];
    const keys = new Set<string>();
    JSON.parse(json, (key, value: unknown) => {
      keys.add(key);
      return value;
    });
    for (const field of questionFields) expect(keys.has(field), field).toBe(false);
    // 架空の問題の文・選択肢・分類の文字も入らない
    for (const text of [q1.stem, q1.choices[0]!.text, q1.overallExplanation, q1.majorCategory]) expect(json).not.toContain(text);
    expect(json).not.toContain('架空');
  });

  it('書き出し → 読み込みで同じ中身に戻る', () => {
    const original = contents();
    const file = serializer.deserialize(serializer.serialize(original, EXPORTED_AT));
    expect(file.exportedAt).toEqual(EXPORTED_AT);
    expect(file.answers.map((a) => a.toSnapshot())).toEqual(original.answers.map((a) => a.toSnapshot()));
    expect(file.bookmarks.map((b) => b.toSnapshot())).toEqual(original.bookmarks.map((b) => b.toSnapshot()));
    expect(file.answerMarks.map((m) => m.toSnapshot())).toEqual(original.answerMarks.map((m) => m.toSnapshot()));
    expect(file.settings).toEqual(original.settings);
  });

  it('版1のファイル（PR 20 より前に書き出したもの。印が無い）は、印なしとして読む', () => {
    const root = exported();
    const file = serializer.deserialize(JSON.stringify({ ...without(root, 'answerMarks'), schemaVersion: 1 }));
    expect(file.answers).toHaveLength(2);
    expect(file.answerMarks).toEqual([]);
  });

  it('試験日なしも往復する', () => {
    const file = serializer.deserialize(serializer.serialize({ ...contents(), settings: { ...contents().settings, examDate: null } }, EXPORTED_AT));
    expect(file.settings.examDate).toBeNull();
  });

  it('試験日の無い前の版のファイル（PR 11 で書き出したもの）は、試験日なしとして読む', () => {
    const root = exported();
    const file = serializer.deserialize(JSON.stringify({ ...root, settings: without(root.settings, 'examDate') }));
    expect(file.settings).toEqual({ shuffleChoices: false, fontSize: 'xlarge', examDate: null });
  });

  it('回答もブックマークも無いファイルも読める', () => {
    const file = serializer.deserialize(serializer.serialize({ ...contents(), answers: [], bookmarks: [], answerMarks: [] }, EXPORTED_AT));
    expect(file.answers).toEqual([]);
    expect(file.bookmarks).toEqual([]);
  });

  it('ほかのアプリのファイル（mochimono-check のバックアップなど）は「このアプリのファイルではない」', () => {
    expect(problemOf(JSON.stringify({ schemaVersion: 7, checklists: [] }))).toBe('other-app');
    expect(problemOf(JSON.stringify({ ...exported(), app: 'mochimono-check' }))).toBe('other-app');
  });

  it('アプリより新しい版のファイルは「新しいバージョン」', () => {
    expect(problemOf(JSON.stringify({ ...exported(), schemaVersion: 4 }))).toBe('newer');
  });

  const corrupt: [string, (root: ReturnType<typeof exported>) => unknown][] = [
    ['schemaVersion が無い', (root) => without(root, 'schemaVersion')],
    ['schemaVersion が 0', (root) => ({ ...root, schemaVersion: 0 })],
    ['exportedAt が日時でない', (root) => ({ ...root, exportedAt: 'きのう' })],
    ['answers が無い', (root) => without(root, 'answers')],
    ['回答の記号が違う', (root) => ({ ...root, answers: [{ ...root.answers[0], chosenKey: 'e' }] })],
    ['回答の問題 ID の形が違う', (root) => ({ ...root, answers: [{ ...root.answers[0], questionId: 'GK9-1' }] })],
    ['回答の ID が重複', (root) => ({ ...root, answers: [root.answers[0], root.answers[0]] })],
    ['bookmarks が配列でない', (root) => ({ ...root, bookmarks: {} })],
    ['ブックマークの真偽が無い', (root) => ({ ...root, bookmarks: [{ ...root.bookmarks[0], bookmarked: 'yes' }] })],
    ['ブックマークの問題が重複', (root) => ({ ...root, bookmarks: [root.bookmarks[0], root.bookmarks[0]] })],
    ['版2なのに answerMarks が無い', (root) => without(root, 'answerMarks')],
    ['印の真偽が無い', (root) => ({ ...root, answerMarks: [{ ...root.answerMarks[0], unsure: 'yes' }] })],
    ['印の回答が重複', (root) => ({ ...root, answerMarks: [root.answerMarks[0], root.answerMarks[0]] })],
    ['settings が無い', (root) => without(root, 'settings')],
    ['文字の大きさが違う', (root) => ({ ...root, settings: { ...root.settings, fontSize: 'huge' } })],
    ['試験日が無い日付', (root) => ({ ...root, settings: { ...root.settings, examDate: '2027-02-30' } })],
    ['試験日の形が違う', (root) => ({ ...root, settings: { ...root.settings, examDate: '2027/03/01' } })],
  ];
  it.each(corrupt)('%s なら「壊れている」', (_label, change) => {
    expect(problemOf(JSON.stringify(change(exported())))).toBe('corrupt');
  });

  it.each([
    ['JSON でない', '{"app": '],
    ['空', ''],
    ['配列', '[]'],
  ])('%s なら「壊れている」', (_label, json) => {
    expect(problemOf(json)).toBe('corrupt');
  });

  it('壊れているときの理由は cause に入る（画面には出さない）', () => {
    const error = (() => {
      try {
        serializer.deserialize(JSON.stringify({ ...exported(), answers: [{ id: 'x' }] }));
      } catch (e) {
        return e;
      }
    })();
    expect(error).toBeInstanceOf(BackupImportError);
    expect(String((error as BackupImportError).cause)).toContain('answers[0]');
  });

  it('古い版のファイルは、IndexedDB と同じレコードの移行で今の形にしてから読む', () => {
    // 版2 → 版3 で回答の chosen を chosenKey に改めた、という架空の移行
    const v3 = new JsonBackupSerializer(3, {
      answers: {
        2: ({ chosen, ...rest }) => ({ ...rest, chosenKey: chosen }),
      },
    });
    const root = exported();
    const oldAnswers = root.answers.map(({ chosenKey, ...rest }) => ({ ...rest, chosen: chosenKey }));
    const file = v3.deserialize(JSON.stringify({ ...root, schemaVersion: 2, answers: oldAnswers }));
    expect(file.answers.map((a) => a.chosenKey)).toEqual(contents().answers.map((a) => a.chosenKey));
    // 書き出すときは今の版
    expect(JSON.parse(v3.serialize(contents(), EXPORTED_AT)).schemaVersion).toBe(3);
  });
});

describe('バックアップの資格（PR 35）', () => {
  it('資格の無い前のファイルは G検定として読み、知らない資格は壊れているとして断る', () => {
    expect(serializer.deserialize(JSON.stringify(without(exported(), 'certification'))).certification).toBe('g-kentei');
    expect(serializer.deserialize(JSON.stringify({ ...exported(), certification: 'sg' })).certification).toBe('sg');
    expect(problemOf(JSON.stringify({ ...exported(), certification: 'fe' }))).toBe('corrupt');
  });
});
