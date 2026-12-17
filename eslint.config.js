import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/**
 * 保存領域の全消去の禁止（design.md 3.6）。同じ github.io のドメインの mochimono-check と保存領域を共有するので、
 * localStorage・sessionStorage を丸ごと消さない。自分のキーだけを removeItem で消す
 */
const STORAGE_CLEAR_MESSAGE = '保存領域は mochimono-check と共有なので全消去しない。自分のキー（storageKeys.ts）だけを removeItem で消す';
const storageClearProperties = [
  { object: 'localStorage', property: 'clear', message: STORAGE_CLEAR_MESSAGE },
  { object: 'sessionStorage', property: 'clear', message: STORAGE_CLEAR_MESSAGE },
];
// window.localStorage.clear() のように、何かのプロパティとして書いた場合
const storageClearSyntax = [
  {
    selector: "MemberExpression[property.name='clear'][object.type='MemberExpression'][object.property.name=/^(localStorage|sessionStorage)$/]",
    message: STORAGE_CLEAR_MESSAGE,
  },
];

export default tseslint.config(
  { ignores: ['dist', 'dev-dist', 'node_modules', 'test-results', 'playwright-report', '.claude', 'private', 'tests/fixtures'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2022, globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-restricted-properties': ['error', ...storageClearProperties],
      'no-restricted-syntax': ['error', ...storageClearSyntax],
    },
  },
  {
    // 手元と CI で動かす Node のスクリプト（教材チェックなど）と設定ファイル
    files: ['**/*.{js,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.node },
  },
  {
    // Node で動かすテスト（*.node.test.ts・*.fixture.test.ts）は tsconfig.test-node.json で型を確かめる
    files: ['vite.config.ts', 'playwright.config.ts', 'scripts/**/*.ts', 'e2e/**/*.ts', 'src/**/*.node.test.ts', 'src/**/*.fixture.test.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // ドメイン層は他レイヤー・React・ブラウザ・pdf.js に依存しない（CLAUDE.md アーキテクチャ）
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/application/**', '**/infrastructure/**', '**/ui/**'], message: 'domain から他レイヤーを import しない' },
            { group: ['react', 'react-dom', 'react-router'], message: 'domain は React に依存しない' },
            { group: ['pdfjs-dist', 'pdfjs-dist/**'], message: 'domain は pdf.js に依存しない（pdf.js を触るのは infrastructure の PdfJsReader だけ）' },
          ],
        },
      ],
      'no-restricted-globals': ['error', 'window', 'document', 'navigator', 'crypto', 'localStorage', 'sessionStorage', 'indexedDB'],
      'no-restricted-properties': [
        'error',
        ...storageClearProperties,
        { object: 'Math', property: 'random', message: 'domain では Math.random() を使わない。Random を引数で受け取る' },
      ],
      // 現在時刻は now 引数で受け取る（design.md 2.1）。引数付きの new Date(x) は使ってよい
      'no-restricted-syntax': [
        'error',
        ...storageClearSyntax,
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'domain では new Date() で現在時刻を取らない。now: Date を引数で受け取る',
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: 'domain では Date.now() を使わない。now: Date を引数で受け取る',
        },
      ],
    },
  },
  {
    // アプリケーション層は UI・インフラに依存しない
    files: ['src/application/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/ui/**', '**/infrastructure/**'], message: 'application から ui / infrastructure を import しない（テストを除く）' }] },
      ],
    },
  },
  {
    files: ['src/application/**/*.test.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
);
