import { MOCK_EXAM_WARNING_MS } from '../../config/mockExam';
import { SUBJECT_SHORT_NAMES } from '../../config/subjects';
import type { MockExam, MockExamOutcome, MockExamPreset, MockExamResult, MockExamSubjectScore } from '../../domain/exam/MockExam';
import type { SubjectCode } from '../../domain/question/SubjectCode';
import { SUBJECT_CODES } from '../../domain/question/SubjectCode';
import { percentText } from './quiz';

const pad2 = (n: number) => String(n).padStart(2, '0');

/** 模試の長さ（「29問・20分」） */
export function presetLabel(preset: MockExamPreset): string {
  return `${preset.questionCount}問・${Math.round(preset.timeLimitMs / 60_000)}分`;
}

/** 残り時間（「18:05」。秒は切り上げ。0 以下は「0:00」） */
export function remainingText(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${pad2(seconds % 60)}`;
}

/** 残り時間の色を変えるか（残り5分から。色だけでなく「残りわずか」の文字でも示す） */
export function isRemainingLow(ms: number): boolean {
  return ms <= MOCK_EXAM_WARNING_MS;
}

/** 使った時間（「18分05秒」「20分」） */
export function usedTimeText(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  return seconds % 60 === 0 ? `${minutes}分` : `${minutes}分${pad2(seconds % 60)}秒`;
}

/** 時刻（端末のローカル。「21:05」） */
export function clockText(at: Date): string {
  return `${at.getHours()}:${pad2(at.getMinutes())}`;
}

/** 日時（端末のローカル。「12/17 21:05」） */
export function dateTimeText(at: Date): string {
  return `${at.getMonth() + 1}/${at.getDate()} ${clockText(at)}`;
}

/** 途中の模試の要約（「12 / 29問目・締め切り 21:25」。ホーム・準備の画面の「続きから」） */
export function activeExamText(exam: Pick<MockExam, 'position' | 'questionIds' | 'deadline'>): string {
  return `${exam.position + 1} / ${exam.questionIds.length}問目・締め切り ${clockText(exam.deadline())}`;
}

/** 得点（「29問中 20問 正解（69%）」） */
export function examScoreText(result: Pick<MockExamResult, 'total' | 'correct'>): string {
  return `${result.total}問中 ${result.correct}問 正解（${percentText(result.correct, result.total)}）`;
}

/** 得点の下の行（「不正解 6問・未回答 3問」） */
export function examBreakdownText(result: Pick<MockExamResult, 'wrong' | 'unanswered'>): string {
  return `不正解 ${result.wrong}問・未回答 ${result.unanswered}問`;
}

/** 使った時間の行（「使った時間 18分05秒（制限 20分）」。時間切れなら「時間切れ（制限 20分）」） */
export function examTimeText(result: Pick<MockExamResult, 'usedMs'>, preset: MockExamPreset): string {
  const limit = `制限 ${usedTimeText(preset.timeLimitMs)}`;
  return result.usedMs >= preset.timeLimitMs ? `時間切れ（${limit}）` : `使った時間 ${usedTimeText(result.usedMs)}（${limit}）`;
}

/** 科目ごとの得点の1行（「機械学習」「4 / 5問（80%）」） */
export function subjectScoreText(score: MockExamSubjectScore): { name: string; score: string } {
  return { name: SUBJECT_SHORT_NAMES[score.subject], score: `${score.correct} / ${score.total}問（${percentText(score.correct, score.total)}）` };
}

/** これまでの結果の1行（「12/17 21:05」「29問・20分」「20 / 29問（69%）」） */
export function examHistoryText(exam: MockExam): { when: string; preset: string; score: string } {
  const result = exam.result();
  return {
    when: dateTimeText(exam.finishedAt!),
    preset: presetLabel(exam.preset),
    score: `${result.correct} / ${result.total}問（${percentText(result.correct, result.total)}）`,
  };
}

/** 採点の結果の記号と文字（色だけで示さない） */
export const OUTCOME_MARKS: Readonly<Record<MockExamOutcome, { symbol: string; text: string }>> = {
  correct: { symbol: '○', text: '正解' },
  wrong: { symbol: '✗', text: '不正解' },
  unanswered: { symbol: '−', text: '未回答' },
};

/** 終了の確認の文（未回答・見直すの数。0 のものは言わない） */
export function finishConfirmMessage(exam: Pick<MockExam, 'unansweredCount' | 'flaggedCount'>): string {
  const counts = [
    exam.unansweredCount() > 0 ? `未回答が ${exam.unansweredCount()}問` : null,
    exam.flaggedCount() > 0 ? `見直すの印が ${exam.flaggedCount()}問` : null,
  ].filter((text) => text !== null);
  const lead = counts.length === 0 ? 'すべての問題に答えました。' : `${counts.join('、')}あります。`;
  return `${lead}終了すると採点して、正解と解説を出します（未回答は不正解として数えます）。`;
}

/** 新しく始める確認の文（途中の模試を終わらせる） */
export function restartConfirmMessage(active: Pick<MockExam, 'position' | 'questionIds' | 'deadline'>): string {
  return `途中の模試（${activeExamText(active)}）は終了して採点します。選んだ答えは記録に残ります。`;
}

/** 問題の一覧の番号の読み上げ（「12問目・答えた・見直す」） */
export function gridCellLabel(index: number, answered: boolean, flagged: boolean): string {
  return [`${index + 1}問目`, answered ? '答えた' : '未回答', flagged ? '見直す' : null].filter((text) => text !== null).join('・');
}

/**
 * 準備の画面の、出せる問題についての知らせ（取り込んでいない科目がある・数が足りない）。問題が1問も無ければ空
 */
export function poolNotes(pool: readonly { subject: SubjectCode; count: number }[], preset: MockExamPreset): string[] {
  if (pool.length === 0) return [];
  const notes: string[] = [];
  if (pool.length < SUBJECT_CODES.length) notes.push(`取り込んだ ${pool.length}科目（${pool.map((p) => p.subject).join('・')}）だけから出します。`);
  const total = pool.reduce((sum, p) => sum + p.count, 0);
  if (total < preset.questionCount) notes.push(`出せる問題が ${total}問なので、${total}問で出します（時間は ${usedTimeText(preset.timeLimitMs)}のまま）。`);
  return notes;
}
