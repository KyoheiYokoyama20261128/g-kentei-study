import type { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import type { ExplanationBlock, Question } from '../../domain/question/Question';
import { explanationHeading, sourceLabelText } from '../format/quiz';
import { useEasyExplanation } from '../hooks/useEasyExplanation';
import { EasyExplanationView } from './EasyExplanationView';

/**
 * 解説（順はドメインの explanationsInReadingOrder で決める: 選んだ肢 → 正解の肢 → 総合解説 → 残りの肢。design.md 5.3 S3）。
 * やさしい解説（design.md 4.9）が取り込んであれば、一番上に出す。
 * 見出しは太字で区切り、シャッフルしていれば教材の記号を添える。最後に対象（シラバス）と、追加した問題のもとにした箇所。
 * 見出しの段（headingLevel）は置く画面に合わせる（h1 のすぐ下なら 2、問題ごとの見出しの下なら 3。段を飛ばさない）
 */
export function ExplanationList({
  question,
  blocks,
  order,
  syllabusNote,
  reference,
  headingLevel,
}: {
  /** やさしい解説を探す問題（ID と正答の記号） */
  question: Pick<Question, 'id' | 'correctKey'>;
  blocks: readonly ExplanationBlock[];
  order: ChoiceOrder;
  syllabusNote: string | null;
  /** 追加した問題の、もとにした箇所（教科書の章・節・ページ。教材の PDF の問題は null。design.md 4.8） */
  reference: string | null;
  headingLevel: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const easy = useEasyExplanation(question);
  return (
    <section className="explanations" aria-label="解説">
      {easy !== null && <EasyExplanationView explanation={easy} headingLevel={headingLevel} />}
      {blocks.map((block) => {
        const source = block.kind === 'choice' ? sourceLabelText(block.key, order) : null;
        return (
          <div key={block.kind === 'choice' ? block.key : 'overall'} className={`explanation explanation--${block.kind === 'choice' ? block.role : 'overall'}`}>
            <Heading className="explanation__title">
              {explanationHeading(block, order)}
              {source !== null && <span className="explanation__source">（{source}）</span>}
            </Heading>
            <p className="explanation__text">{block.text}</p>
          </div>
        );
      })}
      {syllabusNote !== null && <p className="explanation__syllabus">対象：{syllabusNote}</p>}
      {reference !== null && <p className="explanation__syllabus">もとにした箇所: {reference}</p>}
    </section>
  );
}
