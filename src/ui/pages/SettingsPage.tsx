import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { SUBJECT_NAMES } from '../../config/subjects';
import type { Textbook } from '../../domain/question/Textbook';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { importedAtText, textbookCountText } from '../format/textbookSummary';
import { useTextbooks } from '../hooks/useTextbooks';
import { FORWARD } from '../navigation';
import { useServices } from '../ServiceContext';

/**
 * S7 設定（design.md 5.3）。いまは教材データ（取り込み済みの冊・取り込み・削除）・この端末の保存・版。
 * 選択肢のシャッフル・文字の大きさは PR 9、試験日・バックアップは第2段階で足す
 */
export function SettingsPage() {
  return (
    <div className="page">
      <PageHeader title="設定" back={{ parent: '/', label: 'ホーム' }} />
      <main className="page__content">
        <TextbookSection />
        <StorageSection />
        <section className="section" aria-labelledby="settings-version-title">
          <h2 id="settings-version-title" className="section__title">
            版
          </h2>
          <p className="settings-row">{__APP_BUILD_ID__}</p>
        </section>
      </main>
    </div>
  );
}

/** 教材データ: 取り込んだ冊の一覧と削除（学習記録は残る。design.md 4.6）、取り込みの画面へ */
function TextbookSection() {
  const { textbookImport } = useServices();
  const state = useTextbooks();
  const [deleting, setDeleting] = useState<Textbook | null>(null);

  return (
    <section className="section" aria-labelledby="settings-textbooks-title">
      <h2 id="settings-textbooks-title" className="section__title">
        教材データ
      </h2>
      {state.status === 'loading' && <div aria-busy="true" />}
      {state.status === 'error' && <LoadError error={state.error} />}
      {state.status === 'ready' && state.data.length === 0 && <p className="settings-row settings-row--muted">取り込んだ教材はありません</p>}
      {state.status === 'ready' && state.data.length > 0 && (
        <ul className="settings-list" aria-label="取り込んだ教材">
          {state.data.map((textbook) => (
            <li key={textbook.subject} className="settings-row textbook-row">
              <div className="textbook-row__text">
                <p className="textbook-row__title">
                  {textbook.subject} {SUBJECT_NAMES[textbook.subject]}
                </p>
                <p className="textbook-row__meta">
                  {textbookCountText(textbook)}・{importedAtText(textbook.importedAt)}
                </p>
              </div>
              <button
                type="button"
                className="button button--secondary textbook-row__delete"
                onClick={() => setDeleting(textbook)}
                aria-label={`${textbook.subject} を削除`}
              >
                削除
              </button>
            </li>
          ))}
        </ul>
      )}
      <Link to="/import" state={FORWARD} className="button button--primary button--block">
        教材を取り込む
      </Link>
      <ConfirmDialog
        open={deleting !== null}
        title={deleting === null ? '' : `${deleting.subject} の問題を削除しますか？`}
        message="取り込んだ問題を、この端末から削除します。回答の記録は残り、取り込み直せばまた結びつきます。"
        confirmLabel="削除する"
        danger
        onConfirm={async () => {
          if (deleting === null) return;
          await textbookImport.deleteTextbook(deleting.subject);
          setDeleting(null);
        }}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}

/** この端末の保存: 消されにくい設定（永続化）の結果と、ホーム画面に追加して使う案内（design.md 3.6・5.5） */
function StorageSection() {
  const { persistentStorage } = useServices();
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    void persistentStorage.then((value) => {
      if (active) setPersisted(value);
    });
    return () => {
      active = false;
    };
  }, [persistentStorage]);

  return (
    <section className="section" aria-labelledby="settings-storage-title">
      <h2 id="settings-storage-title" className="section__title">
        この端末の保存
      </h2>
      <p className="settings-row">消されにくい設定: {persisted === null ? '確かめています' : persisted ? '有効' : '無効'}</p>
      <p className="settings-row settings-row--muted">
        問題と記録はこの端末の中だけに保存します。Safari のタブで使うと、しばらく使わないうちに消されることがあるので、ホーム画面に追加して使ってください。
      </p>
    </section>
  );
}
