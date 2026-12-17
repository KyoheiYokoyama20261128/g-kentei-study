import { NewerDataVersionError, StorageUnavailableError } from '../../domain/shared/errors';
import { errorMessage } from '../format/errorMessage';
import { StatusMessage } from './StatusMessage';

/**
 * 画面の読み込みに失敗したときの表示（design.md 3.4・5.5）。
 * 新しいバージョンのデータなら［再読み込み］、保存領域が使えないなら原因の見当を出す
 */
export function LoadError({ error }: { error: unknown }) {
  return (
    <StatusMessage>
      <p role="alert">{errorMessage(error)}</p>
      {error instanceof StorageUnavailableError && (
        <p className="status-message__note">
          プライベートブラウズでは保存できません。ホーム画面に追加して使うか、端末の空き容量を確かめてください。
        </p>
      )}
      {error instanceof NewerDataVersionError && (
        <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
          再読み込み
        </button>
      )}
    </StatusMessage>
  );
}
