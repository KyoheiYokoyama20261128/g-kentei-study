import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { QuizCriteria } from '../../domain/quiz/QuizCriteria';
import { useServices } from '../ServiceContext';
import { errorMessage } from '../format/errorMessage';
import { criteriaText } from '../format/quiz';
import { FORWARD } from '../navigation';

/**
 * 途中の演習が無いときの「すぐに解く」（全科目・未回答から10問。design.md 5.3 S1）。
 * 今日のメニューの下に出すとき（secondary。PR 29）は、ボタンを控えめにする
 */
export function QuickStartCard({ criteria, secondary = false }: { criteria: QuizCriteria; secondary?: boolean }) {
  const { quiz } = useServices();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const start = async () => {
    setPending(true);
    setError(null);
    try {
      await quiz.start(criteria);
      void navigate('/quiz', { state: FORWARD });
    } catch (e) {
      setError(e);
      setPending(false);
    }
  };

  return (
    <section className="card quick-start" aria-labelledby="quick-start-title">
      <h2 id="quick-start-title" className="card__title">
        すぐに解く
      </h2>
      <p className="quick-start__criteria">
        {criteriaText(criteria)}から{criteria.limit}問
      </p>
      {error !== null && (
        <p className="form-error" role="alert">
          {errorMessage(error)}
        </p>
      )}
      <button type="button" className={`button ${secondary ? 'button--secondary' : 'button--primary'}`} disabled={pending} onClick={() => void start()}>
        始める
      </button>
    </section>
  );
}
