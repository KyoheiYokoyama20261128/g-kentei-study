/**
 * ブラウザに保存するときの名前の一覧（design.md 3.6）。
 *
 * 同じ github.io のドメインの mochimono-check と保存領域（localStorage・sessionStorage・IndexedDB・BroadcastChannel）を
 * 共有するので、名前は必ず `g-kentei-study:` で始め、ここ1か所に集める。全部が接頭辞で始まることはテストで確かめる。
 * 名前を足すときもここに書く（ほかのファイルに文字列で書かない）
 */
export const STORAGE_PREFIX = 'g-kentei-study:';

export const storageKeys = {
  /** IndexedDB の DB 名（問題・回答・セッション・ブックマーク。design.md 3.2） */
  database: 'g-kentei-study:main',
  /** localStorage: 設定（design.md 3.5） */
  settings: 'g-kentei-study:settings:v1',
  /** sessionStorage: 新しい版の公開で読み込み直した時刻（何度も読み込み直さないように。design.md 5.5） */
  staleReloadAt: 'g-kentei-study:stale-reload-at',
  /** BroadcastChannel: 別のタブ・ウィンドウへの変更の通知（design.md 3.1） */
  changeChannel: 'g-kentei-study:changes',
} as const;

export type StorageKeyName = keyof typeof storageKeys;
