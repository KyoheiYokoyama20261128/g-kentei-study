import { describe, expect, it } from 'vitest';
import type { EasyExplanationDraft } from '../../application/explanations/EasyExplanationService';
import { readEasyExplanationFile } from '../../domain/question/easyExplanationFile';
import { fictionalEasyFileText } from '../../testing/fictionalEasyExplanations';
import type { ImportDraft, PackDraft } from '../../application/import/TextbookImportService';
import { readQuestionPack } from '../../domain/question/questionPack';
import { fictionalPackText } from '../../testing/fictionalPack';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import { parseTextbook } from '../../domain/textbook/TextbookParser';
import { validateTextbook } from '../../domain/textbook/TextbookValidator';
import { fictionalTextbookPages, type FictionalTextbookOptions } from '../../testing/fictionalTextbook';
import {
  chosenCount,
  chosenExplanations,
  chosenDrafts,
  chosenPacks,
  duplicateOf,
  importReducer,
  INITIAL_IMPORT_STATE,
  packDuplicateOf,
  readingProgress,
  type ImportAction,
  type ImportState,
} from './importBooks';

/** 架空の教材を解析・検証した下書き（科目が分からなければ report は null） */
function draftOf(fileName: string, options: FictionalTextbookOptions): ImportDraft {
  const parsed = parseTextbook(fictionalTextbookPages(options), { fileName });
  return { fileName, parsed, report: parsed.subject === null ? null : validateTextbook(parsed, parsed.subject) };
}

const withSubject = (draft: ImportDraft, subject: SubjectCode): ImportDraft => ({ ...draft, report: validateTextbook(draft.parsed, subject) });

const GK01 = draftOf('a.pdf', { subject: 'GK01' });
const GK01_AGAIN = draftOf('b.pdf', { subject: 'GK01', corrupt: { dropOverall: [5] } });
const GK02_PARTIAL = draftOf('c.pdf', { subject: 'GK02', corrupt: { dropOverall: [42], answerMismatch: [107] } });
const UNKNOWN = draftOf('d.pdf', { subject: 'GK03', headerSubject: false });
const EMPTY = draftOf('e.pdf', { subject: 'GK04', count: 0 });

function run(...actions: ImportAction[]): ImportState {
  return actions.reduce(importReducer, INITIAL_IMPORT_STATE);
}

const add = (...names: string[]): ImportAction => ({ type: 'add', books: names.map((fileName, i) => ({ id: i + 1, fileName })) });

describe('取り込みの画面の状態', () => {
  it('選んだ冊は待ち → 読んでいる → 読めた／読めなかった の順に進む', () => {
    let state = run(add('a.pdf', 'b.pdf'));
    expect(state.books.map((b) => b.status)).toEqual(['waiting', 'waiting']);
    expect(readingProgress(state)).toEqual({ book: 1, books: 2, page: 0, pages: 0 });
    state = importReducer(state, { type: 'progress', id: 1, page: 34, pages: 77 });
    expect(readingProgress(state)).toEqual({ book: 1, books: 2, page: 34, pages: 77 });
    state = importReducer(state, { type: 'read', id: 1, draft: GK01 });
    state = importReducer(state, { type: 'progress', id: 2, page: 1, pages: 3 });
    expect(readingProgress(state)).toEqual({ book: 2, books: 2, page: 1, pages: 3 });
    state = importReducer(state, { type: 'failed', id: 2, error: new Error('x') });
    expect(state.books.map((b) => b.status)).toEqual(['read', 'failed']);
    expect(readingProgress(state)).toBeNull();
  });

  it('保存するのは、科目が決まり合格した問題が1問以上ある冊だけ', () => {
    const state = run(
      add('a.pdf', 'c.pdf', 'd.pdf', 'e.pdf', 'f.pdf'),
      { type: 'read', id: 1, draft: GK01 },
      { type: 'read', id: 2, draft: GK02_PARTIAL },
      { type: 'read', id: 3, draft: UNKNOWN },
      { type: 'read', id: 4, draft: EMPTY },
      { type: 'failed', id: 5, error: new Error('x') },
    );
    expect(chosenDrafts(state).map((d) => d.fileName)).toEqual(['a.pdf', 'c.pdf']);
    expect(chosenCount(state)).toEqual({ textbooks: 2, packs: 0, questions: 298, explanations: 0 });
  });

  it('科目を選ぶと保存する冊に入る', () => {
    const state = run(add('d.pdf'), { type: 'read', id: 1, draft: UNKNOWN }, { type: 'subject', id: 1, draft: withSubject(UNKNOWN, 'GK03') });
    expect(chosenCount(state)).toEqual({ textbooks: 1, packs: 0, questions: 150, explanations: 0 });
  });

  it('同じ科目の冊が2つなら、先に選んだ冊を保存し、選び直せる', () => {
    let state = run(add('a.pdf', 'b.pdf'), { type: 'read', id: 1, draft: GK01 }, { type: 'read', id: 2, draft: GK01_AGAIN });
    expect(chosenDrafts(state).map((d) => d.fileName)).toEqual(['a.pdf']);
    expect(duplicateOf(state, 1)).toEqual({ subject: 'GK01', chosen: true });
    expect(duplicateOf(state, 2)).toEqual({ subject: 'GK01', chosen: false });

    state = importReducer(state, { type: 'prefer', id: 2 });
    expect(chosenDrafts(state).map((d) => d.fileName)).toEqual(['b.pdf']);
    expect(chosenCount(state)).toEqual({ textbooks: 1, packs: 0, questions: 149, explanations: 0 });
    expect(duplicateOf(state, 2)).toEqual({ subject: 'GK01', chosen: true });

    // 選んだ冊を外すと、残った冊を保存する
    state = importReducer(state, { type: 'remove', id: 2 });
    expect(chosenDrafts(state).map((d) => d.fileName)).toEqual(['a.pdf']);
    expect(duplicateOf(state, 1)).toBeNull();
  });

  it('科目を選び直して重なったら、先に選んだ冊を保存する', () => {
    const state = run(
      add('a.pdf', 'c.pdf'),
      { type: 'read', id: 1, draft: GK01 },
      { type: 'read', id: 2, draft: GK02_PARTIAL },
      { type: 'subject', id: 2, draft: withSubject(GK02_PARTIAL, 'GK01') },
    );
    expect(chosenDrafts(state).map((d) => d.fileName)).toEqual(['a.pdf']);
    expect(duplicateOf(state, 2)).toEqual({ subject: 'GK01', chosen: false });
  });

  it('同じ科目でない冊を「この冊を保存する」にしても何も変わらない', () => {
    const state = run(add('d.pdf'), { type: 'read', id: 1, draft: UNKNOWN });
    expect(importReducer(state, { type: 'prefer', id: 1 })).toBe(state);
  });
});

describe('追加問題ファイル（design.md 4.8）', () => {
  const packOf = (fileName: string, options: Parameters<typeof fictionalPackText>[0] = {}): PackDraft => ({
    fileName,
    report: readQuestionPack(fictionalPackText(options)),
  });
  const OTHER_PACK_ID = '0f3e9b1c-8a2d-4e5f-9b6a-1c2d3e4f5a6b';

  it('冊と一緒に数え、保存できるファイルだけを保存する', () => {
    const state = run(
      add('a.pdf', 'T1.gkq.json', 'broken.gkq.json'),
      { type: 'read', id: 1, draft: GK01 },
      { type: 'pack', id: 2, pack: packOf('T1.gkq.json', { count: 12 }) },
      { type: 'pack', id: 3, pack: { fileName: 'broken.gkq.json', report: readQuestionPack('{') } },
    );
    expect(state.books.map((b) => b.status)).toEqual(['read', 'pack', 'pack']);
    expect(readingProgress(state)).toBeNull();
    expect(chosenCount(state)).toEqual({ textbooks: 1, packs: 1, questions: 162, explanations: 0 });
    expect(chosenPacks(state).map((p) => p.fileName)).toEqual(['T1.gkq.json']);
  });

  it('同じ記号・同じファイルが2つあれば、どちらも保存しない（外すと残ったほうを保存する）', () => {
    let state = run(
      add('a.gkq.json', 'b.gkq.json', 'c.gkq.json'),
      { type: 'pack', id: 1, pack: packOf('a.gkq.json') },
      { type: 'pack', id: 2, pack: packOf('b.gkq.json', { packId: OTHER_PACK_ID }) },
      { type: 'pack', id: 3, pack: packOf('c.gkq.json', { packId: '1d2e3f40-5a6b-4c7d-8e9f-0a1b2c3d4e5f', code: 'T2' }) },
    );
    expect(packDuplicateOf(state, 1)).toBe('T1');
    expect(packDuplicateOf(state, 2)).toBe('T1');
    expect(packDuplicateOf(state, 3)).toBeNull();
    expect(chosenPacks(state).map((p) => p.fileName)).toEqual(['c.gkq.json']);
    state = importReducer(state, { type: 'remove', id: 1 });
    expect(chosenPacks(state).map((p) => p.fileName)).toEqual(['b.gkq.json', 'c.gkq.json']);
    // 同じ packId で記号を変えたファイルも重なりとして扱う
    const samePack = run(add('a', 'b'), { type: 'pack', id: 1, pack: packOf('a') }, { type: 'pack', id: 2, pack: packOf('b', { code: 'T5' }) });
    expect(chosenPacks(samePack)).toEqual([]);
  });
});

describe('やさしい解説ファイル（design.md 4.9）', () => {
  const NOW = new Date('2026-12-20T03:00:00.000Z');
  const easyOf = (fileName: string, ids: string[]): EasyExplanationDraft => ({
    fileName,
    report: readEasyExplanationFile(fictionalEasyFileText(ids.map((questionId) => ({ questionId, correctKey: 'a' as const }))), NOW),
  });

  it('冊と一緒に数え、保存できるファイルだけを保存する。同じ問題は1つと数える', () => {
    const state = run(
      add('a.pdf', 'E1.gke.json', 'E2.gke.json', 'broken.gke.json'),
      { type: 'read', id: 1, draft: GK01 },
      { type: 'explanations', id: 2, explanations: easyOf('E1.gke.json', ['GK01-0001', 'GK01-0002']) },
      { type: 'explanations', id: 3, explanations: easyOf('E2.gke.json', ['GK01-0002', 'GK01-0003']) },
      { type: 'explanations', id: 4, explanations: { fileName: 'broken.gke.json', report: readEasyExplanationFile('{', NOW) } },
    );
    expect(state.books.map((b) => b.status)).toEqual(['read', 'explanations', 'explanations', 'explanations']);
    expect(readingProgress(state)).toBeNull();
    expect(chosenCount(state)).toEqual({ textbooks: 1, packs: 0, questions: 150, explanations: 3 });
    expect(chosenExplanations(state).map((d) => d.fileName)).toEqual(['E1.gke.json', 'E2.gke.json']);
  });
});
