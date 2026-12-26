import { useId } from 'react';
import { Link } from 'react-router';
import { CERTIFICATIONS } from '../../config/certifications';
import { FORWARD } from '../navigation';
import { useServices } from '../ServiceContext';

/** 問題がまだ無いときの案内と取り込みへのボタン（ホーム・出題条件。資格で取り込むものが違う。design.md 5.3） */
export function EmptyMaterial() {
  const { certification } = useServices();
  const titleId = useId();
  const usesPdf = CERTIFICATIONS[certification].material === 'textbook';
  return (
    <section className="empty-state" aria-labelledby={titleId}>
      <h2 id={titleId} className="empty-state__title">
        {usesPdf ? '教材がまだありません' : '問題がまだありません'}
      </h2>
      <p>
        {usesPdf
          ? 'まず教材の PDF を取り込みます。解析はこの端末の中だけで行います。'
          : `まず${CERTIFICATIONS[certification].name}の追加問題ファイル（.gkq.json）を取り込みます。中身はこの端末の中だけで読みます。`}
      </p>
      <Link to="/import" state={FORWARD} className="button button--primary">
        {usesPdf ? '教材を取り込む' : '問題を取り込む'}
      </Link>
    </section>
  );
}
