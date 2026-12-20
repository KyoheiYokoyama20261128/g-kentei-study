import { useNavigate, useLocation } from 'react-router';

/** 画面遷移のときに付ける state */
export interface NavState {
  /** アプリ内のリンクで進んで来た。「戻る」で履歴を1つ戻ってよい */
  canGoBack?: boolean;
  /**
   * 親画面以外から来た（例: 設定 → 取り込み → 保存してホーム）。「戻る」で親画面に置き換える。
   * 置き換えた親画面の下には元の画面があるので、親画面からは履歴を戻れる。
   */
  replaceWithParent?: boolean;
  /** 取り込みの画面で保存した冊・追加問題ファイルと問題の数（ホームに「保存しました」を出す） */
  imported?: { textbooks: number; packs: number; questions: number; explanations?: number };
}
export const FORWARD: NavState = { canGoBack: true };

/**
 * 左上の「戻る」など。アプリ内で進んで来たなら履歴を戻り（iOS の端スワイプと同じ動き）、
 * URL を直接開いたときなど戻り先がなければ親の画面に置き換える。
 */
export function useGoBack(parent: string): () => void {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as NavState | null;
  return () => {
    if (state?.replaceWithParent) void navigate(parent, { replace: true, state: FORWARD });
    else if (state?.canGoBack) void navigate(-1);
    else void navigate(parent, { replace: true });
  };
}
