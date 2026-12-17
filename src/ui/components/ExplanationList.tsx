import type { ChoiceOrder } from '../../domain/question/ChoiceOrder';
import type { ExplanationBlock } from '../../domain/question/Question';
import { explanationHeading, sourceLabelText } from '../format/quiz';

/**
 * 解説（順はドメインの explanationsInReadingOrder で決める: 選んだ肢 → 正解の肢 → 総合解説 → 残りの肢。design.md 5.3 S3）。
 * 見出しは太字で区切り、シャッフルしていれば教材の記号を添える
 */
export function ExplanationList({ blocks, order, syllabusNote }: { blocks: readonly ExplanationBlock[]; order: ChoiceOrder; syllabusNote: string | null }) {
  return (
    <section className="explanations" aria-label="解説">
      {blocks.map((block) => {
        const source = block.kind === 'choice' ? sourceLabelText(block.key, order) : null;
        return (
          <div key={block.kind === 'choice' ? block.key : 'overall'} className={`explanation explanation--${block.kind === 'choice' ? block.role : 'overall'}`}>
            <h3 className="explanation__title">
              {explanationHeading(block, order)}
              {source !== null && <span className="explanation__source">（{source}）</span>}
            </h3>
            <p className="explanation__text">{block.text}</p>
          </div>
        );
      })}
      {syllabusNote !== null && <p className="explanation__syllabus">対象：{syllabusNote}</p>}
    </section>
  );
}
