import type { Question } from '../question/Question';
import type { QuestionId } from '../question/QuestionId';
import { SUBJECT_CODES, type SubjectCode } from '../question/SubjectCode';
import { shuffle, type Random } from '../shared/Random';
import type { MockExamPreset } from './MockExam';

/** 模試の問題の選び方（資格ごと。値は src/config/certifications.ts） */
export interface MockExamRule {
  /** 'textbook' は教材の PDF の問題だけ（追加した問題は本番の形に近いとは限らないため）、'all' はすべて */
  readonly source: 'textbook' | 'all';
  /** 科目ごとの問題の数の比。null なら均等（余りは乱数で選んだ科目に1問ずつ） */
  readonly weights: Readonly<Partial<Record<SubjectCode, number>>> | null;
}

/** G検定の選び方（教材の PDF の問題から、6科目均等） */
const EVEN_TEXTBOOK_RULE: MockExamRule = { source: 'textbook', weights: null };

/**
 * 模試の問題を選ぶ（design.md 2.6・8.2 Q10）。
 * - 取り込んである科目から、均等か、決めた比（rule.weights。PR 35）で選ぶ。均等で割り切れない分は、乱数で選んだ科目に1問ずつ足す
 *   （29問・6科目なら 5・5・5・5・5・4）。比で割り切れない分は、端数の大きい科目から1問ずつ足す
 * - 科目の問題が足りなければ、ほかの科目から足す。全部で足りなければ、ある分だけ
 * - 科目の中はランダムに選ぶ（難易度の割合はそろえず、未回答も優先しない）
 * - 並びは科目の順（本番に近く、科目ごとの得点と見比べやすい）。科目の中は選んだ順（ランダム）
 */
export function selectForMockExam(questions: readonly Question[], preset: MockExamPreset, random: Random, rule: MockExamRule = EVEN_TEXTBOOK_RULE): QuestionId[] {
  const bySubject = groupBySubject(questions, rule);
  const subjects = SUBJECT_CODES.filter((s) => bySubject.has(s));
  if (subjects.length === 0) return [];

  const available = subjects.map((s) => bySubject.get(s)!.length);
  const { weights } = rule;
  const start =
    weights === null
      ? available.map(() => 0)
      : weightedQuotas(
          available,
          subjects.map((s) => weights[s] ?? 0),
          preset.questionCount,
          random,
        );
  const quotas = fillEvenly(available, start, preset.questionCount, random);
  return subjects.flatMap((subject, i) =>
    shuffle(bySubject.get(subject)!, random)
      .slice(0, quotas[i])
      .map((q) => q.id),
  );
}

/** 模試に出せる問題の数（科目の順。問題のある科目だけ）。準備の画面で、取り込んでいない科目を知らせるのに使う */
export function mockExamPool(questions: readonly Question[], rule: MockExamRule = EVEN_TEXTBOOK_RULE): { readonly subject: SubjectCode; readonly count: number }[] {
  const bySubject = groupBySubject(questions, rule);
  return SUBJECT_CODES.flatMap((subject) => {
    const count = bySubject.get(subject)?.length ?? 0;
    return count > 0 ? [{ subject, count }] : [];
  });
}

function groupBySubject(questions: readonly Question[], rule: MockExamRule): Map<SubjectCode, Question[]> {
  const bySubject = new Map<SubjectCode, Question[]>();
  for (const question of questions) {
    if (rule.source === 'textbook' && question.source !== 'textbook') continue;
    const list = bySubject.get(question.subject) ?? [];
    list.push(question);
    bySubject.set(question.subject, list);
  }
  return bySubject;
}

/** 比で分けた科目ごとの数（端数の大きい科目から1問ずつ足す。同じなら乱数。問題が足りない科目はある分だけ） */
function weightedQuotas(available: readonly number[], weights: readonly number[], count: number, random: Random): number[] {
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (total <= 0) return available.map(() => 0);
  const quotas = weights.map((w) => Math.floor((count * w) / total));
  const remaining = count - quotas.reduce((sum, n) => sum + n, 0);
  // 端数は count × w を total で割った余り（整数で比べる）。安定な並べ替えなので、同じ端数は混ぜた順のまま
  const byFraction = shuffle(
    weights.map((_, i) => i),
    random,
  ).sort((a, b) => ((count * weights[b]!) % total) - ((count * weights[a]!) % total));
  for (const i of byFraction.slice(0, remaining)) quotas[i]! += 1;
  return quotas.map((n, i) => Math.min(n, available[i]!));
}

/** start から count 問になるまで、まだ問題のある科目に均等に足す（余りは乱数の科目に1問ずつ。足りない科目の分はほかの科目へ） */
function fillEvenly(available: readonly number[], start: readonly number[], count: number, random: Random): number[] {
  const quotas = [...start];
  let remaining = Math.min(count, available.reduce((sum, n) => sum + n, 0)) - quotas.reduce((sum, n) => sum + n, 0);
  while (remaining > 0) {
    const open = available.flatMap((n, i) => (quotas[i]! < n ? [i] : []));
    const each = Math.floor(remaining / open.length);
    if (each > 0) {
      for (const i of open) {
        const add = Math.min(each, available[i]! - quotas[i]!);
        quotas[i]! += add;
        remaining -= add;
      }
      continue;
    }
    // 余り（科目の数より少ない）は、乱数で選んだ科目に1問ずつ
    for (const i of shuffle(open, random).slice(0, remaining)) {
      quotas[i]! += 1;
      remaining -= 1;
    }
  }
  return quotas;
}
