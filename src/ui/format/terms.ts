import { SUBJECT_SHORT_NAMES } from '../../config/subjects';
import { SUBJECT_CODES, type SubjectCode } from '../../domain/question/SubjectCode';
import { termCardsOf, type TermCard, type TermDeck } from '../../domain/question/TermDeck';

/** 出てきた問題として並べる ID の数（多ければ「ほか n問」） */
const SOURCE_IDS = 3;

/** 用語カード（S15）の範囲の選択肢（「すべて（45語）」「GK01 基礎・歴史（12語）」。用語のある科目だけ） */
export function termSubjectOptions(cards: readonly TermCard[]): { value: SubjectCode | ''; label: string }[] {
  const subjects = SUBJECT_CODES.map((subject) => ({ subject, count: termCardsOf(cards, subject).length })).filter((s) => s.count > 0);
  return [
    { value: '', label: `すべて（${cards.length}語）` },
    ...subjects.map(({ subject, count }) => ({ value: subject, label: `${subject} ${SUBJECT_SHORT_NAMES[subject]}（${count}語）` })),
  ];
}

/** 進み具合（「覚えた 3 / 20語」） */
export function termProgressText(deck: TermDeck): string {
  return `覚えた ${deck.rememberedCount()} / ${deck.roundCount}語`;
}

/** 出てきた問題（「GK01-0001・GK01-0002 の解説より」「…・GK02-0004 ほか2問の解説より」） */
export function termSourceText(card: TermCard): string {
  const ids = card.questionIds.slice(0, SOURCE_IDS).join('・');
  const more = card.questionIds.length - SOURCE_IDS;
  return more > 0 ? `${ids} ほか${more}問の解説より` : `${ids} の解説より`;
}
