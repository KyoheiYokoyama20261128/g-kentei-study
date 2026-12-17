import type { PdfReader, ReadProgress } from '../application/import/PdfReader';
import { FileReadError } from '../application/import/importErrors';
import { isSubjectCode } from '../domain/question/SubjectCode';
import type { PageText } from '../domain/textbook/PageText';
import { fictionalTextbookPages, type FictionalTextbookOptions } from '../testing/fictionalTextbook';

/**
 * 開発・通しのテスト専用の PDF の読み取り（VITE_FAKE_PDF=1。design.md 7.1）。
 * どのファイルを選んでも、中身は読まずに**架空の教材**の文字の断片を返す（実物の教材は使わない）。
 * ファイルの中身（UTF-8 の文字）で、返す架空の教材を選べる（通しのテストがその場で作るファイル）:
 *
 * - `fake:GK01`（GK01〜GK06）: その科目の全問合格の冊
 * - `fake:GK02:problems`: 2問に問題点がある冊（0041 肢ごとの解説が3つ・0107 正答と【正】の肢が違う）
 * - `fake:GK06:noanswer`: 「正答：」の行が1つも無い冊（番号は全部あるのに1問も読めない。調査用の情報が出る）
 * - `fake:empty`: 問題が1問も無い（教材の PDF でないものを選んだ）
 * - `fake:broken`: 開けない（パスワード付きなど）
 * - それ以外（空のファイル・開発で選んだ PDF など）: 見出しに科目の無い GK01 の冊（科目はファイル名から探し、無ければ画面で選ぶ）
 */
export class FakePdfReader implements PdfReader {
  constructor(
    /** 1ページごとに待つ時間（進み具合の表示を見えるようにする） */
    private readonly pageDelayMs = 4,
  ) {}

  async readPages(pdf: ArrayBuffer, onProgress?: ReadProgress, signal?: AbortSignal): Promise<PageText[]> {
    signal?.throwIfAborted();
    const options = fakeOptionsOf(pdf);
    if (options === 'broken') throw new FileReadError();
    const pages = fictionalTextbookPages(options);
    for (let i = 0; i < pages.length; i++) {
      await delay(this.pageDelayMs);
      signal?.throwIfAborted();
      onProgress?.(i + 1, pages.length);
    }
    return pages;
  }
}

/** ファイルの中身から架空の教材の形を選ぶ */
export function fakeOptionsOf(pdf: ArrayBuffer): FictionalTextbookOptions | 'broken' {
  const text = new TextDecoder().decode(pdf.slice(0, 64)).trim();
  const [prefix, subject, variant] = text.split(':');
  if (prefix !== 'fake') return { subject: 'GK01', headerSubject: false };
  if (subject === 'broken') return 'broken';
  if (subject === 'empty') return { count: 0 };
  if (subject === undefined || !isSubjectCode(subject)) return { subject: 'GK01', headerSubject: false };
  if (variant === 'problems') {
    // 0041 は正解がアなので、エの解説を消しても問題点は「肢ごとの解説」だけになる
    return { subject, corrupt: { dropExplanation: [{ number: 41, key: 'd' }], answerMismatch: [107] } };
  }
  if (variant === 'noanswer') {
    return { subject, corrupt: { dropAnswerLine: Array.from({ length: 150 }, (_, i) => i + 1) } };
  }
  return { subject };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
