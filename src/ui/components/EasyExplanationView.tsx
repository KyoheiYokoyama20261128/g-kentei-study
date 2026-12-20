import type { EasyExplanation } from '../../domain/question/EasyExplanation';

/**
 * やさしい解説（design.md 4.9・5.3 S3）。解説の一番上に枠で囲んで出す: 本文（改行で段落）→ ひとことポイント → 用語。
 * 見出しの段は解説の見出し（ExplanationList）と同じ
 */
export function EasyExplanationView({ explanation, headingLevel }: { explanation: EasyExplanation; headingLevel: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const paragraphs = explanation.body.split(/\n+/).filter((p) => p.trim() !== '');
  return (
    <div className="explanation explanation--easy">
      <Heading className="explanation__title">やさしい解説</Heading>
      {paragraphs.map((p, i) => (
        <p key={i} className="explanation__text">
          {p}
        </p>
      ))}
      {explanation.point !== null && (
        <p className="easy-point">
          <strong className="easy-point__label">ひとことポイント</strong>
          {explanation.point}
        </p>
      )}
      {explanation.terms.length > 0 && (
        <dl className="easy-terms" aria-label="用語">
          {explanation.terms.map((t) => (
            <div key={t.term} className="easy-terms__item">
              <dt className="easy-terms__term">{t.term}</dt>
              <dd className="easy-terms__meaning">{t.meaning}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
