import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import type { BackupSummary } from '../../application/backup/BackupService';
import type { FontSize } from '../../application/settings/SettingsStore';
import { CERTIFICATIONS } from '../../config/certifications';
import { FINAL_REVIEW_DAYS } from '../../config/studyPlan';
import { SUBJECT_NAMES } from '../../config/subjects';
import type { ImportedPack } from '../../domain/question/ImportedPack';
import { nextPackCode } from '../../domain/question/questionPack';
import type { Textbook } from '../../domain/question/Textbook';
import { LocalDate } from '../../domain/shared/LocalDate';
import { ChoiceChips, type ChipOption } from '../components/Chips';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LoadError } from '../components/LoadError';
import { PageHeader } from '../components/PageHeader';
import { exportedNotice, lastBackupText, restoreConfirmMessage, restoredNotice } from '../format/backup';
import { errorMessage } from '../format/errorMessage';
import { dateInputValue, parseDateInput } from '../format/studyPlan';
import { easyStoredText } from '../format/easyExplanationReport';
import { importedAtText, textbookCountText } from '../format/textbookSummary';
import { useLoad } from '../hooks/useLoad';
import { useNow } from '../hooks/useNow';
import { useTextbooks } from '../hooks/useTextbooks';
import { FORWARD } from '../navigation';
import { useServices } from '../ServiceContext';

const FONT_SIZE_OPTIONS: readonly ChipOption<FontSize>[] = [
  { value: 'standard', label: '標準' },
  { value: 'large', label: '大' },
  { value: 'xlarge', label: '特大' },
];

/**
 * S7 設定（design.md 5.3）。演習（選択肢のシャッフル）・表示（文字の大きさ）・試験日・教材データ（取り込み済みの冊・取り込み・削除）・
 * バックアップ（学習記録と設定の書き出し・読み込み）・この端末の保存・版
 */
export function SettingsPage() {
  return (
    <div className="page">
      <PageHeader title="設定" back={{ parent: '/', label: 'ホーム' }} />
      <main className="page__content">
        <PreferenceSection />
        <ExamDateSection />
        <TextbookSection />
        <BackupSection />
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

/** 演習と表示: 選択肢のシャッフル（次に始める演習から。design.md 8.2 Q4）と文字の大きさ（すぐに変わる） */
function PreferenceSection() {
  const { settings } = useServices();
  const current = useSyncExternalStore(
    (listener) => settings.subscribe(listener),
    () => settings.get(),
  );
  const shuffleId = useId();
  const shuffleNoteId = useId();

  return (
    <section className="section" aria-labelledby="settings-preference-title">
      <h2 id="settings-preference-title" className="section__title">
        演習と表示
      </h2>
      <div className="settings-list">
        <div className="settings-row switch-row">
          <label htmlFor={shuffleId} className="switch-row__label">
            選択肢をシャッフル
          </label>
          <input
            id={shuffleId}
            type="checkbox"
            role="switch"
            className="switch"
            checked={current.shuffleChoices}
            aria-describedby={shuffleNoteId}
            onChange={(e) => settings.update({ shuffleChoices: e.target.checked })}
          />
        </div>
        <p id={shuffleNoteId} className="settings-row settings-row--muted">
          ア〜エの並びを演習ごとに入れ替えます。次に始める演習から変わります。
        </p>
        <div className="settings-row">
          <ChoiceChips
            legend="文字の大きさ"
            name="settings-font-size"
            options={FONT_SIZE_OPTIONS}
            value={current.fontSize}
            onChange={(fontSize) => settings.update({ fontSize })}
          />
        </div>
      </div>
    </section>
  );
}

/**
 * 試験日（design.md 2.4・5.3 S7）。ホームに試験までの日数と今日の目標を出す。日付は端末の日付の選び方（iPhone はカレンダー）で選び、
 * 選んだらすぐに保存する。今日より前の日付は選べない（設定済みの過ぎた日付はそのまま出し、ホームで設定し直しを案内する）
 */
function ExamDateSection() {
  const { certification, settings } = useServices();
  const examDate = useSyncExternalStore(
    (listener) => settings.subscribe(listener),
    () => settings.get().examDate,
  );
  const today = LocalDate.fromDate(useNow());
  const inputId = useId();
  const noteId = useId();

  return (
    <section className="section" aria-labelledby="settings-exam-title">
      <h2 id="settings-exam-title" className="section__title">
        試験日（{CERTIFICATIONS[certification].name}）
      </h2>
      <div className="settings-list">
        <div className="settings-row date-row">
          <input
            id={inputId}
            type="date"
            className="date-input"
            aria-labelledby="settings-exam-title"
            aria-describedby={noteId}
            value={dateInputValue(examDate)}
            min={dateInputValue(today)}
            onChange={(e) => settings.update({ examDate: parseDateInput(e.target.value) })}
          />
          {examDate !== null && (
            <button
              type="button"
              className="button button--secondary"
              aria-label="試験日を消す"
              onClick={() => settings.update({ examDate: null })}
            >
              消す
            </button>
          )}
        </div>
        <p id={noteId} className="settings-row settings-row--muted">
          {examDate === null && '未設定です。欄をタップして日付を選ぶと、'}
          ホームに、試験までの日数と今日の目標（新しく解く問題の数）を出します。試験の直前{FINAL_REVIEW_DAYS}日は復習に使えるよう、新しい問題を早めに解き終える配分にします。
        </p>
      </div>
    </section>
  );
}

/**
 * 教材データ: 取り込んだ冊・追加問題ファイルの一覧と削除・やさしい解説の数と削除（学習記録は残る。design.md 4.6・4.8・4.9）、取り込みの画面へ。
 * 追加問題ファイルは次に作るファイルの記号も出す（Claude に伝えて、記号が重ならないように）
 */
function TextbookSection() {
  const { certification, textbookImport, learning, easyExplanations } = useServices();
  const usesPdf = CERTIFICATIONS[certification].material === 'textbook';
  const state = useTextbooks();
  const easy = useLoad(
    () => easyExplanations.findAll().then((all) => all.size),
    (listener) => easyExplanations.subscribe(listener),
    [easyExplanations],
  );
  const [deletingEasy, setDeletingEasy] = useState(false);
  const packs = useLoad(
    () => textbookImport.listPacks(),
    (listener) => textbookImport.subscribe(listener),
    [textbookImport],
  );
  // 次に作るファイルの記号は、取り込み済みの記号と学習記録に残る記号（消したファイルの分）を避ける（design.md 4.8）
  const recordedCodes = useLoad(
    () => learning.recordedPackCodes(),
    (listener) => learning.subscribe(listener),
    [learning],
  );
  const [deleting, setDeleting] = useState<Textbook | null>(null);
  const [deletingPack, setDeletingPack] = useState<ImportedPack | null>(null);

  return (
    <section className="section" aria-labelledby="settings-textbooks-title">
      <h2 id="settings-textbooks-title" className="section__title">
        教材データ
      </h2>
      {state.status === 'loading' && <div aria-busy="true" />}
      {state.status === 'error' && <LoadError error={state.error} />}
      {usesPdf && state.status === 'ready' && state.data.length === 0 && <p className="settings-row settings-row--muted">取り込んだ教材はありません</p>}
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
      <h3 id="settings-packs-title" className="section__subtitle">
        追加問題
      </h3>
      {packs.status === 'loading' && <div aria-busy="true" />}
      {packs.status === 'error' && <LoadError error={packs.error} />}
      {packs.status === 'ready' && packs.data.length > 0 && (
        <ul className="settings-list" aria-labelledby="settings-packs-title">
          {packs.data.map((pack) => (
            <li key={pack.packId} className="settings-row textbook-row">
              <div className="textbook-row__text">
                <p className="textbook-row__title">
                  {pack.code} {pack.title}
                </p>
                <p className="textbook-row__meta">
                  {textbookCountText(pack)}・{importedAtText(pack.importedAt)}
                </p>
              </div>
              <button
                type="button"
                className="button button--secondary textbook-row__delete"
                onClick={() => setDeletingPack(pack)}
                aria-label={`${pack.code} を削除`}
              >
                削除
              </button>
            </li>
          ))}
        </ul>
      )}
      {packs.status === 'ready' && recordedCodes.status !== 'loading' && (
        <p className="settings-row settings-row--muted">
          {packs.data.length === 0 && '取り込んだ追加問題ファイルはありません。'}次に作るファイルの記号:{' '}
          {nextPackCode([...packs.data.map((pack) => pack.code), ...(recordedCodes.status === 'ready' ? recordedCodes.data : [])], certification)}
        </p>
      )}
      <h3 id="settings-easy-title" className="section__subtitle">
        やさしい解説
      </h3>
      {easy.status === 'loading' && <div aria-busy="true" />}
      {easy.status === 'error' && <LoadError error={easy.error} />}
      {easy.status === 'ready' && easy.data === 0 && <p className="settings-row settings-row--muted">取り込んだやさしい解説はありません</p>}
      {easy.status === 'ready' && easy.data > 0 && (
        <div className="settings-row textbook-row">
          <div className="textbook-row__text">
            <p className="textbook-row__title">{easyStoredText(easy.data)}</p>
          </div>
          <button
            type="button"
            className="button button--secondary textbook-row__delete"
            onClick={() => setDeletingEasy(true)}
            aria-label="やさしい解説をすべて削除"
          >
            削除
          </button>
        </div>
      )}
      <Link to="/import" state={FORWARD} className="button button--primary button--block">
        {usesPdf ? '教材を取り込む' : '問題を取り込む'}
      </Link>
      <ConfirmDialog
        open={deletingEasy}
        title="やさしい解説をすべて削除しますか？"
        message="取り込んだやさしい解説を、この端末から削除します。教材の問題と回答の記録は残ります。ファイルを取り込み直せばまた出ます。"
        confirmLabel="削除する"
        danger
        onConfirm={async () => {
          await easyExplanations.deleteAll();
          setDeletingEasy(false);
        }}
        onCancel={() => setDeletingEasy(false)}
      />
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
      <ConfirmDialog
        open={deletingPack !== null}
        title={deletingPack === null ? '' : `${deletingPack.code} の追加問題を削除しますか？`}
        message="取り込んだ追加問題を、この端末から削除します。回答の記録は残り、同じファイルを取り込み直せばまた結びつきます。"
        confirmLabel="削除する"
        danger
        onConfirm={async () => {
          if (deletingPack === null) return;
          await textbookImport.deletePack(deletingPack.packId);
          setDeletingPack(null);
        }}
        onCancel={() => setDeletingPack(null)}
      />
    </section>
  );
}

type Notice = { kind: 'ok' | 'error'; text: string } | null;

/**
 * バックアップ: 学習記録（回答・ブックマーク）と設定を1つのファイルに書き出す・読み込む（design.md 3.7）。
 * 教材の問題は入れない。読み込みは中身を確かめてから確認ダイアログを出し、全部を置き換える（mochimono-check の設定の画面と同じ流れ）
 */
function BackupSection() {
  const { certification, backup, backupFiles, settings } = useServices();
  const lastBackupAt = useSyncExternalStore(
    (listener) => settings.subscribe(listener),
    () => settings.get().lastBackupAt,
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  /** 選んだファイル（中身を確かめた後。確認ダイアログに出す） */
  const [pending, setPending] = useState<{ name: string; text: string; summary: BackupSummary } | null>(null);

  const exportBackup = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const { fileName, json, summary } = await backup.exportAll();
      const result = await backupFiles.save(fileName, json);
      // 渡せた（共有シート・ダウンロード）ときだけ書き出した日時を残す（ホームの知らせ。PR 18）
      if (result !== 'cancelled') backup.recordExported(summary.exportedAt);
      const text = exportedNotice(result, fileName, summary);
      if (text !== null) setNotice({ kind: 'ok', text });
    } catch (e) {
      setNotice({ kind: 'error', text: errorMessage(e) });
    }
    setBusy(false);
  };

  const pickBackup = () => {
    setNotice(null);
    // ファイルの選択はタップの処理の中ですぐに開く（ユーザーの操作の中でないと開けないブラウザがある）
    backupFiles.pick().then(
      (file) => {
        if (file === null) return;
        try {
          setPending({ ...file, summary: backup.inspect(file.text) });
        } catch (e) {
          setNotice({ kind: 'error', text: errorMessage(e) });
        }
      },
      () => setNotice({ kind: 'error', text: 'ファイルを読み込めませんでした' }),
    );
  };

  const restore = async () => {
    if (pending === null) return;
    const summary = await backup.importReplacingAll(pending.text);
    setPending(null);
    setNotice({ kind: 'ok', text: restoredNotice(summary) });
  };

  return (
    <section className="section" aria-labelledby="settings-backup-title">
      <h2 id="settings-backup-title" className="section__title">
        バックアップ
      </h2>
      <p className="settings-row settings-row--muted">
        {CERTIFICATIONS[certification].name}の学習の記録（回答・ブックマーク）と設定を1つのファイルに保存します。ほかの資格の記録は入らないので、ホームの［資格］で切り替えて、資格ごとに書き出してください。教材の問題は入りません。機種変更のときは、新しい端末で教材を取り込み、このファイルを読み込んでください。iPhone では共有メニューから「“ファイル”に保存」を選べます。
      </p>
      <p className="settings-row settings-row--muted">{lastBackupText(lastBackupAt)}</p>
      {notice !== null && (
        <p className={notice.kind === 'ok' ? 'notice' : 'form-error form-error--block'} role={notice.kind === 'ok' ? 'status' : 'alert'}>
          {notice.text}
        </p>
      )}
      <div className="settings-actions">
        <button type="button" className="button button--primary" disabled={busy} onClick={() => void exportBackup()}>
          書き出す
        </button>
        <button type="button" className="button button--secondary" disabled={busy} onClick={pickBackup}>
          読み込む
        </button>
      </div>
      <ConfirmDialog
        open={pending !== null}
        title="バックアップを読み込みますか？"
        message={pending === null ? undefined : restoreConfirmMessage(pending.name, pending.summary)}
        confirmLabel="読み込む"
        danger
        onConfirm={restore}
        onCancel={() => setPending(null)}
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
