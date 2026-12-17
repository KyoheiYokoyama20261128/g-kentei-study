/// <reference types="vite/client" />

/** アプリの版（ビルドしたコミットの短い ID。vite.config.ts の define。エラーの画面の「詳しい内容」に出す） */
declare const __APP_BUILD_ID__: string;

interface ImportMetaEnv {
  /**
   * 開発・通しのテスト専用: '1' なら PDF の読み取りを架空の教材（src/dev/FakePdfReader.ts）に差し替える（design.md 7.1）。
   * 本番ビルドでは無視される
   */
  readonly VITE_FAKE_PDF?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
