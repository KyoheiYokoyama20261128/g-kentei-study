/**
 * ほかのタブが新しい版で保存データを開いた後の画面（design.md 3.4）。
 * この画面では読み書きしない（古い版のまま書くと新しい版のデータを壊すので）。データは消さない
 */
export function DataVersionScreen() {
  return (
    <main className="crash-screen">
      <div className="crash-screen__message" role="alert">
        <h1 className="crash-screen__title">新しいバージョンのデータです</h1>
        <p className="crash-screen__text">ほかの画面で新しいバージョンのアプリが開かれました。データは消えていません。再読み込みしてください。</p>
      </div>
      <button type="button" className="button button--primary button--block" onClick={() => window.location.reload()}>
        再読み込み
      </button>
    </main>
  );
}
