/**
 * 非同期の処理を受け付けた順に1つずつ実行する。
 * 取り込み・回答・バックアップの読み込みのサービスで1つを共有し（composition root で注入。design.md 2.8）、
 * 「取得 → 保存」の間に別の変更（復元を含む）が割り込んで上書きしないようにする。
 */
export class SerialExecutor {
  private tail: Promise<unknown> = Promise.resolve();

  /** 前の処理が終わって（成功・失敗どちらでも）から task を実行する。結果・例外はそのまま返す */
  run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.tail.then(task);
    this.tail = result.catch(() => undefined);
    return result;
  }
}
