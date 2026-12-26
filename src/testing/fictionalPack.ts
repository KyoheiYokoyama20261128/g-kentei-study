/**
 * 架空の追加問題ファイル（design.md 4.7・4.8）。追加問題の検証・取り込みのテストと、通しのテストで使う。
 * **中身はすべて自作の架空の問題**（「ぶどう法」など）。教材・教科書の文は使わない（CLAUDE.md）。
 * ファイルにはせず、テストの中で文字列・バイト列として作る（`*.gkq.json` はリポジトリに置かない）
 */
import { CHOICE_KEYS, type ChoiceKey } from '../domain/question/ChoiceKey';
import type { Difficulty } from '../domain/question/Difficulty';
import { Question } from '../domain/question/Question';
import { QUESTION_PACK_FORMAT, QUESTION_PACK_SCHEMA_VERSION } from '../domain/question/questionPack';
import { certificationOfPackCode, subjectsOf } from '../domain/question/Certification';
import type { SubjectCode } from '../domain/question/SubjectCode';

export const FICTIONAL_PACK_ID = '7a0c3f52-1e4b-4c8d-9f60-2b5d8e1a4c37';

const NAMES = ['ぶどう法', 'すもも法', 'びわ法', 'あんず法', 'ざくろ法'];
const DIFFICULTIES: readonly Difficulty[] = ['basic', 'standard', 'advanced'];
const CORRECT_KEYS: readonly ChoiceKey[] = ['b', 'd', 'a', 'c'];

export interface FictionalPackOptions {
  readonly packId?: string;
  readonly code?: string;
  readonly title?: string;
  /** 問題の数（番号は 1 から） */
  readonly count?: number;
  /** 問題の科目（順に割り当てる）。省けば記号の資格の科目を順に（T1 なら GK01〜GK06、S1 なら SG01〜SG06） */
  readonly subjects?: readonly SubjectCode[];
  /** 正解の肢の文に入れる言葉（通しのテストで正解の肢を見つける）。既定は「一度だけ出す」 */
  readonly correctWord?: string;
}

/** 架空の1問（ファイルの形のまま） */
export function fictionalPackQuestion(code: string, number: number, subject: SubjectCode, correctWord = '一度だけ出す') {
  const name = NAMES[(number - 1) % NAMES.length]!;
  const correctKey = CORRECT_KEYS[(number - 1) % CORRECT_KEYS.length]!;
  return {
    id: `${code}-${String(number).padStart(4, '0')}`,
    subject,
    majorCategory: `架空の章${Math.ceil(number / 5)}`,
    minorCategory: `架空の節${number}`,
    difficulty: DIFFICULTIES[(number - 1) % DIFFICULTIES.length]!,
    stem: `架空の追加問題${number}。架空の手法「${name}」の説明として、最も適切なものを1つ選べ。`,
    choices: CHOICE_KEYS.map((key) => ({
      key,
      text: key === correctKey ? `${name}は、架空の果物を数え、架空の結果を${correctWord}手法である。` : `${name}は、架空の果物を数え、架空の結果を何度も出し直す手法である（${key}）。`,
      explanation: key === correctKey ? `正しい。${name}は架空の手法で、結果を${correctWord}。` : `誤り。${name}は結果を何度も出し直すことはない（架空の説明 ${key}）。`,
    })),
    correctKey,
    overallExplanation: `架空の総合解説${number}。${name}は架空の教科書にだけ出てくる手法である。`,
    reference: `架空の教科書 第${Math.ceil(number / 5)}章（p.${10 + number}）`,
    syllabusNote: null,
  };
}

/** 架空の追加問題ファイルの中身（JSON にする前のオブジェクト） */
export function fictionalPack(options: FictionalPackOptions = {}) {
  const code = options.code ?? 'T1';
  const subjects = options.subjects ?? subjectsOf(certificationOfPackCode(code));
  const count = options.count ?? 6;
  return {
    format: QUESTION_PACK_FORMAT,
    schemaVersion: QUESTION_PACK_SCHEMA_VERSION,
    packId: options.packId ?? FICTIONAL_PACK_ID,
    code,
    title: options.title ?? `架空の教科書 ${code}`,
    createdAt: '2026-12-17T12:00:00.000Z',
    questions: Array.from({ length: count }, (_, i) => fictionalPackQuestion(code, i + 1, subjects[i % subjects.length]!, options.correctWord)),
  };
}

/** 架空の追加問題ファイルの文字列 */
export function fictionalPackText(options: FictionalPackOptions = {}): string {
  return JSON.stringify(fictionalPack(options), null, 2);
}

/** 架空の追加した問題（Question。リポジトリ・出題のテスト用） */
export function fictionalAddedQuestionModel(code: string, number: number, subject: SubjectCode): Question {
  const q = fictionalPackQuestion(code, number, subject);
  return Question.create({ ...q, number, source: 'added' });
}
