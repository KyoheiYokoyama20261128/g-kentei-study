# g-kentei-study

G検定の学習 Web アプリ（PWA）。iPhone の Safari で「ホーム画面に追加」して使う。

教材の PDF は利用者が端末で取り込み、端末の中で解析して保存する。**このリポジトリと公開サイトは教材を持たない**（[CLAUDE.md](CLAUDE.md)「最重要：教材の扱い」）。

- 要件: [docs/requirements.md](docs/requirements.md)
- 設計: [docs/design.md](docs/design.md)

## 開発

Node.js 22 を使う。

```sh
npm install
npm run dev              # 開発サーバー（http://localhost:5173/g-kentei-study/）
npm test                 # テスト（Vitest）
npm run lint             # ESLint
npm run build            # 型チェックと本番ビルド
npm run e2e              # 通しのテスト（Playwright。初回は npx playwright install chromium）
npm run check:materials  # 教材が混ざっていないかの確認（コミットの前に必ず）
```

## 公開

`main` に入ると GitHub Actions（`.github/workflows/deploy.yml`）が教材チェック・lint・テスト・ビルドをしてから GitHub Pages に公開する。
最初に一度だけ、リポジトリの Settings → Pages → Build and deployment の Source を「GitHub Actions」にする。

アイコンを変えたときは `public/icons/icon.svg`・`icon-maskable.svg` を直し、`node scripts/render-icons.mjs` で PNG を作り直す。
