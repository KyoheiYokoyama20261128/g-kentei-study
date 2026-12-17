import type { Question } from '../question/Question';
import type { QuestionId } from '../question/QuestionId';
import { SUBJECT_CODES, type SubjectCode } from '../question/SubjectCode';
import { shuffle, type Random } from '../shared/Random';
import type { MockExamPreset } from './MockExam';

/**
 * 模試の問題を選ぶ（design.md 2.6・8.2 Q10）。
 * - 教材の PDF の問題（`source: 'textbook'`）だけから選ぶ（追加した問題は本番の形に近いとは限らないため）
 * - 取り込んである科目から均等に選ぶ。割り切れない分は、乱数で選んだ科目に1問ずつ足す（29問・6科目なら 5・5・5・5・5・4）
 * - 科目の問題が足りなければ、ほかの科目から足す。全部で足りなければ、ある分だけ
 * - 科目の中はランダムに選ぶ（難易度の割合はそろえず、未回答も優先しない）
 * - 並びは科目の順（本番に近く、科目ごとの得点と見比べやすい）。科目の中は選んだ順（ランダム）
 */
export function selectForMockExam(questions: readonly Question[], preset: MockExamPreset, random: Random): QuestionId[] {
  const bySubject = groupBySubject(questions);
  const subjects = SUBJECT_CODES.filter((s) => bySubject.has(s));
  if (subjects.length === 0) return [];

  const quotas = allocate(
    subjects.map((s) => bySubject.get(s)!.length),
    preset.questionCount,
    random,
  );
  return subjects.flatMap((subject, i) =>
    shuffle(bySubject.get(subject)!, random)
      .slice(0, quotas[i])
      .map((q) => q.id),
  );
}

/** 模試に出せる問題（教材の PDF の問題）の数（科目の順。問題のある科目だけ）。準備の画面で、取り込んでいない科目を知らせるのに使う */
export function mockExamPool(questions: readonly Question[]): { readonly subject: SubjectCode; readonly count: number }[] {
  const bySubject = groupBySubject(questions);
  return SUBJECT_CODES.flatMap((subject) => {
    const count = bySubject.get(subject)?.length ?? 0;
    return count > 0 ? [{ subject, count }] : [];
  });
}

function groupBySubject(questions: readonly Question[]): Map<SubjectCode, Question[]> {
  const bySubject = new Map<SubjectCode, Question[]>();
  for (const question of questions) {
    if (question.source !== 'textbook') continue;
    const list = bySubject.get(question.subject) ?? [];
    list.push(question);
    bySubject.set(question.subject, list);
  }
  return bySubject;
}

/** 科目ごとの数を決める（均等に分け、余りは乱数の科目に1問ずつ。足りない科目の分はほかの科目へ） */
function allocate(available: readonly number[], count: number, random: Random): number[] {
  const quotas = available.map(() => 0);
  let remaining = Math.min(count, available.reduce((sum, n) => sum + n, 0));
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
