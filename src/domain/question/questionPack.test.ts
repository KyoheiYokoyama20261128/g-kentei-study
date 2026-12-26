import { describe, expect, it } from 'vitest';
import { FICTIONAL_PACK_ID, fictionalPack, fictionalPackText } from '../../testing/fictionalPack';
import { ImportedPack } from './ImportedPack';
import { QuestionId } from './QuestionId';
import {
  duplicateCodes,
  isPackFileName,
  nextPackCode,
  packCodesOf,
  packConflicts,
  packFromReport,
  readQuestionPack,
  validateQuestionPack,
  type QuestionPackReport,
} from './questionPack';

const OTHER_PACK_ID = '0f3e9b1c-8a2d-4e5f-9b6a-1c2d3e4f5a6b';

function imported(code: string, packId = OTHER_PACK_ID) {
  return ImportedPack.create({ packId, code, title: `架空のファイル ${code}`, questionCount: 3, problemCount: 0, importedAt: new Date('2026-12-01T00:00:00.000Z') });
}

/** 問題点の要約（ID か何問目か・種類・項目） */
const problemsOf = (report: QuestionPackReport) => report.problems.map((p) => [p.id ?? `#${p.index}`, p.kind, p.field].filter((x) => x !== null).join(' '));
const issuesOf = (report: QuestionPackReport) => report.issues.map((i) => i.kind);

describe('readQuestionPack（追加問題ファイルの検証。design.md 4.8）', () => {
  it('正しいファイルは全問合格で保存できる。問題は追加した問題（ID は記号の形、科目は問題ごと）', () => {
    const report = readQuestionPack(fictionalPackText({ count: 7 }));
    expect(report.issues).toEqual([]);
    expect(report.problems).toEqual([]);
    expect(report.canSave()).toBe(true);
    expect(report.isComplete()).toBe(true);
    expect(report).toMatchObject({ packId: FICTIONAL_PACK_ID, code: 'T1', title: '架空の教科書 T1', totalCount: 7 });
    expect(report.questions.map((q) => q.id)).toEqual(['T1-0001', 'T1-0002', 'T1-0003', 'T1-0004', 'T1-0005', 'T1-0006', 'T1-0007']);
    expect(report.questions.map((q) => q.subject)).toEqual(['GK01', 'GK02', 'GK03', 'GK04', 'GK05', 'GK06', 'GK01']);
    const [first] = report.questions;
    expect(first).toMatchObject({ source: 'added', number: 1, reference: '架空の教科書 第1章（p.11）', syllabusNote: null });
  });

  it('先頭の BOM は読み飛ばす。シラバスの行・もとにした箇所が無い欄は null として読む', () => {
    const pack = fictionalPack({ count: 2 });
    const withoutSyllabus: Record<string, unknown> = { ...pack.questions[0]! };
    delete withoutSyllabus.syllabusNote;
    const withoutReference: Record<string, unknown> = { ...pack.questions[1]! };
    delete withoutReference.reference;
    const report = readQuestionPack(`\uFEFF${JSON.stringify({ ...pack, questions: [withoutSyllabus, withoutReference] })}`);
    expect(report.questions.map((q) => q.id)).toEqual(['T1-0001']);
    expect(problemsOf(report)).toEqual(['T1-0002 invalid-field reference']);
  });

  it('JSON でない・追加問題ファイルでない・新しい版なら、ファイルの問題点だけを出して中は読まない', () => {
    expect(issuesOf(readQuestionPack('{'))).toEqual(['not-json']);
    expect(issuesOf(readQuestionPack('[]'))).toEqual(['not-object']);
    expect(issuesOf(readQuestionPack(JSON.stringify({ ...fictionalPack(), format: 'g-kentei-study/backup' })))).toEqual(['format']);
    expect(issuesOf(readQuestionPack(JSON.stringify({ ...fictionalPack(), schemaVersion: 0 })))).toEqual(['version']);
    const newer = readQuestionPack(JSON.stringify({ ...fictionalPack(), schemaVersion: 2 }));
    expect(newer.issues).toEqual([{ kind: 'newer-version', version: 2 }]);
    expect(newer.totalCount).toBe(0);
    for (const report of [newer, readQuestionPack('{')]) expect(report.canSave()).toBe(false);
  });

  it('packId・記号・名前・作った日時・問題の一覧が正しくなければ保存できない', () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ packId: 'abc' }, 'pack-id'],
      [{ code: 'GK01' }, 'code'],
      [{ code: 'T01' }, 'code'],
      [{ title: ' ' }, 'title'],
      [{ createdAt: '昨日' }, 'created-at'],
      [{ questions: [] }, 'no-questions'],
      [{ questions: {} }, 'no-questions'],
    ];
    for (const [change, kind] of cases) {
      const report = validateQuestionPack({ ...fictionalPack(), ...change });
      expect(issuesOf(report), kind).toEqual([kind]);
      expect(report.canSave(), kind).toBe(false);
    }
  });

  it('記号が正しくなくても、問題ごとの検証は行う（作り直すときにまとめて直せるように）', () => {
    const report = validateQuestionPack({ ...fictionalPack({ count: 2 }), code: 'X1' });
    expect(issuesOf(report)).toEqual(['code']);
    expect(report.questions).toHaveLength(2);
    expect(report.canSave()).toBe(false);
  });

  it('問題ごと: ID の形・記号・教材の問題の ID・重複・欄の中身。不合格の問題だけ保存しない', () => {
    const pack = fictionalPack({ count: 8 });
    const q = pack.questions;
    const questions = [
      q[0],
      { ...q[1], id: 'GK02-0002' },
      { ...q[2], id: 'T2-0003' },
      { ...q[3], id: 'T1-4' },
      { ...q[4], stem: '' },
      { ...q[5], choices: q[5]!.choices.slice(0, 3) },
      { ...q[6], choices: q[6]!.choices.map((c) => (c.key === 'b' ? { ...c, explanation: 1 } : c)) },
      { ...q[7], subject: 'GK07' },
      { ...q[0], stem: '架空の別の問題文' },
      'not an object',
      { ...q[1], correctKey: 'e', id: 'T1-0010' },
      { ...q[2], difficulty: 'hard', id: 'T1-0011' },
      { ...q[3], choices: 'abcd', id: 'T1-0012' },
      { ...q[4], id: 'T1-0013', choices: [null, ...q[4]!.choices.slice(1)] },
      { ...q[0], id: '問題の文が入った ID' },
    ];
    const report = validateQuestionPack({ ...pack, questions });
    expect(report.issues).toEqual([]);
    expect(report.totalCount).toBe(15);
    expect(report.questions).toEqual([]);
    expect(problemsOf(report)).toEqual([
      'T1-0001 duplicate-id',
      'GK02-0002 textbook-id',
      'T2-0003 id-code',
      'T1-4 id-format',
      'T1-0005 invalid-field stem',
      'T1-0006 invalid-field choices',
      'T1-0007 invalid-field choices.b.explanation',
      'T1-0008 invalid-field subject',
      'T1-0001 duplicate-id',
      '#9 not-object',
      'T1-0010 invalid-field correctKey',
      'T1-0011 invalid-field difficulty',
      'T1-0012 invalid-field choices',
      'T1-0013 invalid-field choices.0',
      '#14 id-format',
    ]);
    expect(report.canSave()).toBe(false);
  });

  it('合格した問題があれば、不合格の問題があっても保存できる（全問合格ではない）', () => {
    const pack = fictionalPack({ count: 3 });
    const report = validateQuestionPack({ ...pack, questions: [pack.questions[0], { ...pack.questions[1], overallExplanation: '' }, pack.questions[2]] });
    expect(report.questions.map((q) => q.id)).toEqual(['T1-0001', 'T1-0003']);
    expect(report.canSave()).toBe(true);
    expect(report.isComplete()).toBe(false);
    expect(packFromReport(report, new Date('2026-12-17T03:00:00.000Z')).toSnapshot()).toEqual({
      packId: FICTIONAL_PACK_ID,
      code: 'T1',
      title: '架空の教科書 T1',
      questionCount: 2,
      problemCount: 1,
      importedAt: new Date('2026-12-17T03:00:00.000Z'),
    });
  });

  it('問題点の文言に問題の文を入れない（項目の名前と ID だけ）', () => {
    const pack = fictionalPack({ count: 2 });
    const report = validateQuestionPack({ ...pack, questions: [{ ...pack.questions[0], stem: 42 }, { ...pack.questions[1], subject: '架空の科目' }] });
    expect(JSON.stringify(report.problems)).not.toContain('架空');
  });

  describe('取り込み済みのファイルとの重なり', () => {
    it('同じ記号を別のファイル（別の packId）が使っていれば断る', () => {
      const report = readQuestionPack(fictionalPackText({ code: 'T1' }), [imported('T1')]);
      expect(report.issues).toEqual([{ kind: 'code-in-use', code: 'T1' }]);
      expect(report.canSave()).toBe(false);
      // 問題ごとの検証の結果は出す
      expect(report.questions.length).toBeGreaterThan(0);
    });

    it('同じファイル（同じ packId・記号）の取り込み直しはできる', () => {
      expect(readQuestionPack(fictionalPackText(), [imported('T1', FICTIONAL_PACK_ID), imported('T2')]).canSave()).toBe(true);
      // packId の大文字・小文字は区別しない
      expect(readQuestionPack(fictionalPackText({ packId: FICTIONAL_PACK_ID.toUpperCase() }), [imported('T1', FICTIONAL_PACK_ID)]).canSave()).toBe(true);
    });

    it('同じファイルを前は別の記号で取り込んでいれば断る（問題の ID が変わり、記録が切れるため）', () => {
      const report = readQuestionPack(fictionalPackText({ code: 'T3' }), [imported('T1', FICTIONAL_PACK_ID)]);
      expect(report.issues).toEqual([{ kind: 'code-changed', code: 'T1' }]);
    });

    it('packConflicts は両方を同時に出せる', () => {
      expect(packConflicts(FICTIONAL_PACK_ID, 'T2', [imported('T1', FICTIONAL_PACK_ID), imported('T2')])).toEqual([
        { kind: 'code-in-use', code: 'T2' },
        { kind: 'code-changed', code: 'T1' },
      ]);
    });
  });
});

describe('packFromReport', () => {
  it('保存できない結果からは作らない', () => {
    expect(() => packFromReport(readQuestionPack('{'), new Date('2026-12-17T03:00:00.000Z'))).toThrow();
  });
});

describe('isPackFileName', () => {
  it('.json で終わるファイルを追加問題ファイルとして読む（大文字・後ろに番号が付いた名前も）', () => {
    for (const name of ['T1.gkq.json', 'T1.GKQ.JSON', 'T1.gkq 2.json', 'pack.json']) expect(isPackFileName(name), name).toBe(true);
    for (const name of ['GK01.pdf', 'T1.gkq', 'json.pdf']) expect(isPackFileName(name), name).toBe(false);
  });
});

describe('nextPackCode・duplicateCodes', () => {
  it('次に作るファイルの記号は、使った記号のいちばん大きい数字の次（無ければ T1）', () => {
    expect(nextPackCode([])).toBe('T1');
    expect(nextPackCode(['T2', 'T10', 'T3'])).toBe('T11');
    expect(nextPackCode(['T2', 'T2', 'GK01'])).toBe('T3');
  });

  it('問題 ID から追加した問題の記号を重なりなしで取り出す（教材の問題は入れない）', () => {
    const ids = [QuestionId.added('T2', 1), QuestionId.of('GK01', 3), QuestionId.added('T2', 5), QuestionId.added('T10', 1)];
    expect(packCodesOf(ids)).toEqual(['T2', 'T10']);
    expect(nextPackCode(['T1', ...packCodesOf(ids)])).toBe('T11');
    expect(packCodesOf([])).toEqual([]);
  });

  it('2つ以上ある記号を、最初に出た順に返す', () => {
    expect(duplicateCodes(['T2', 'T1', 'T2', 'T3', 'T1', 'T2'])).toEqual(['T2', 'T1']);
    expect(duplicateCodes(['T1', 'T2'])).toEqual([]);
  });
});

describe('ImportedPack', () => {
  it('packId は UUID（小文字にそろえる）、記号は T と数字、名前は空でない', () => {
    const base = { packId: FICTIONAL_PACK_ID.toUpperCase(), code: 'T1', title: '架空', questionCount: 1, problemCount: 0, importedAt: new Date('2026-12-17T03:00:00.000Z') };
    expect(ImportedPack.create(base).packId).toBe(FICTIONAL_PACK_ID);
    expect(ImportedPack.create(base).isComplete()).toBe(true);
    for (const change of [{ packId: 'x' }, { code: 'GK01' }, { title: '' }, { questionCount: -1 }, { problemCount: 0.5 }, { importedAt: new Date('x') }]) {
      expect(() => ImportedPack.create({ ...base, ...change }), JSON.stringify(change)).toThrow();
    }
  });
});

describe('資格の違うファイル（PR 35）', () => {
  it('S の記号は情報セキュリティマネジメント試験の科目だけ', () => {
    const report = readQuestionPack(fictionalPackText({ code: 'S1', count: 6 }), [], 'sg');
    expect(report.issues).toEqual([]);
    expect(report.isComplete()).toBe(true);
    expect(report.questions.map((q) => q.subject)).toEqual(['SG01', 'SG02', 'SG03', 'SG04', 'SG05', 'SG06']);
    const mixed = readQuestionPack(fictionalPackText({ code: 'S1', count: 2, subjects: ['SG01', 'GK01'] }), [], 'sg');
    expect(problemsOf(mixed)).toEqual(['S1-0002 invalid-field subject']);
  });

  it('選んでいる資格と違えば保存できない（資格を決めない check:pack では断らない）', () => {
    expect(issuesOf(readQuestionPack(fictionalPackText({ code: 'S1' }), [], 'g-kentei'))).toEqual(['other-certification']);
    expect(issuesOf(readQuestionPack(fictionalPackText({ code: 'T1' }), [], 'sg'))).toEqual(['other-certification']);
    expect(readQuestionPack(fictionalPackText({ code: 'S1' }), [], 'g-kentei').canSave()).toBe(false);
    expect(readQuestionPack(fictionalPackText({ code: 'S1' })).canSave()).toBe(true);
  });

  it('次に作るファイルの記号は資格ごとに数える', () => {
    expect(nextPackCode([], 'sg')).toBe('S1');
    expect(nextPackCode(['T4', 'S1', 'S2'], 'sg')).toBe('S3');
    expect(nextPackCode(['T4', 'S9'])).toBe('T5');
  });
});
