import { PageHeader } from '../components/PageHeader';

/**
 * S1 ホーム（design.md 5.3）。いまは雛形で、教材が無いときの案内だけを出す。
 * 「続きから」・科目の一覧は PR 8・9、［教材を取り込む］は PR 6 で足す
 */
export function HomePage() {
  return (
    <div className="page">
      <PageHeader title="G検定 学習" />
      <main className="page__content">
        <section className="empty-state" aria-labelledby="home-empty-title">
          <h2 id="home-empty-title" className="empty-state__title">
            教材がまだありません
          </h2>
          <p>まず教材の PDF を取り込みます。解析はこの端末の中だけで行います。</p>
          <p className="empty-state__note">取り込みの画面は準備中です。</p>
        </section>
      </main>
    </div>
  );
}
