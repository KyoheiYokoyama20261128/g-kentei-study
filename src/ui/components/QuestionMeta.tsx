import { CERTIFICATIONS } from '../../config/certifications';
import type { Question } from '../../domain/question/Question';
import { useServices } from '../ServiceContext';
import { questionMetaText } from '../format/quiz';

/**
 * 問題の上の小さな行（「GK02・大分類・標準」。design.md 5.3 S3）。追加した問題は先頭に「追加」の印を出す
 * （Claude が作った問題なので、教材の問題と見分けられるように。design.md 4.8）。追加した問題しか無い資格では出さない（PR 35）
 */
export function QuestionMeta({ question }: { question: Pick<Question, 'subject' | 'majorCategory' | 'difficulty' | 'source'> }) {
  const { certification } = useServices();
  return (
    <p className="quiz__meta">
      {question.source === 'added' && CERTIFICATIONS[certification].material === 'textbook' && <span className="quiz__added">追加</span>}
      {questionMetaText(question)}
    </p>
  );
}
