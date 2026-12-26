import { Link, isRouteErrorResponse, useRouteError } from 'react-router';
import { CERTIFICATIONS } from '../../config/certifications';
import { ErrorDetails } from '../components/ErrorDetails';
import { PageHeader } from '../components/PageHeader';
import { StatusMessage } from '../components/StatusMessage';
import { useServices } from '../ServiceContext';
import { isReloadingForNewVersion } from '../staleVersion';

/** URL が違う・予期しないエラーのときの画面 */
export function NotFoundPage() {
  const { certification } = useServices();
  const error = useRouteError();
  // 新しい版の公開で画面のファイルが無く、読み込み直しているところ。エラーを一瞬だけ見せないよう何も出さない
  if (isReloadingForNewVersion()) return <div className="page" aria-busy="true" />;
  // ルートのエラーでなく「*」の画面として開いたときは、エラーが無い（react-router 8 では null。前の版では undefined）
  const notFound = error === undefined || error === null || (isRouteErrorResponse(error) && error.status === 404);
  if (!notFound) console.error(error);
  return (
    <div className="page">
      <PageHeader title={CERTIFICATIONS[certification].title} />
      <main className="page__content">
        <StatusMessage>
          <p>{notFound ? 'ページが見つかりません。' : 'エラーが起きました。アプリを開き直してください。'}</p>
          <Link to="/" replace className="button button--secondary">
            ホームへ
          </Link>
          {!notFound && <ErrorDetails error={error} />}
        </StatusMessage>
      </main>
    </div>
  );
}
