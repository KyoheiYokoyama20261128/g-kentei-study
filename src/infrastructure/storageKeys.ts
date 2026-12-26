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
  /** IndexedDB の DB 名（情報セキュリティマネジメント試験。中身の形は main と同じ。PR 35） */
  databaseSg: 'g-kentei-study:sg',
  /** localStorage: 設定（design.md 3.5） */
  settings: 'g-kentei-study:settings:v1',
  /** localStorage: 情報セキュリティマネジメント試験の試験日・前回の出題条件・バックアップの日時（design.md 3.5。PR 35） */
  settingsSg: 'g-kentei-study:sg:settings:v1',
  /** localStorage: 最後に選んだ資格（design.md 3.5。PR 35） */
  certification: 'g-kentei-study:certification:v1',
  /** sessionStorage: 新しい版の公開で読み込み直した時刻（何度も読み込み直さないように。design.md 5.5） */
  staleReloadAt: 'g-kentei-study:stale-reload-at',
  /** BroadcastChannel: 別のタブ・ウィンドウへの変更の通知（design.md 3.1） */
  changeChannel: 'g-kentei-study:changes',
  /** 情報セキュリティマネジメント試験の DB の変更の通知（PR 35） */
  changeChannelSg: 'g-kentei-study:sg:changes',
} as const;

export type StorageKeyName = keyof typeof storageKeys;
