# g-kentei-study

G検定と情報セキュリティマネジメント試験の学習 Web アプリ（PWA）。ホームの［資格］で切り替える。iPhone の Safari で「ホーム画面に追加」して使う。

教材の PDF は利用者が端末で取り込み、端末の中で解析して保存する。**このリポジトリと公開サイトは教材を持たない**（[CLAUDE.md](CLAUDE.md)「最重要：教材の扱い」）。

- 要件: [docs/requirements.md](docs/requirements.md)
- 設計: [docs/design.md](docs/design.md)

## 開発

Node.js 22 を使う。

```sh
npm install
npm run dev              # 開発サーバー（http://localhost:5173/g-kentei-study/）
VITE_FAKE_PDF=1 npm run dev  # PDF の読み取りを架空の教材に差し替える（どのファイルを選んでも架空の教材として読む）
npm test                 # テスト（Vitest）
npm run lint             # ESLint
npm run build            # 型チェックと本番ビルド
npm run e2e              # 通しのテスト（Playwright。初回は npx playwright install chromium）
npm run check:materials  # 教材が混ざっていないかの確認（コミットの前に必ず）
```

### 実物の教材で確かめる（手元だけ）

教材の PDF を `tests/fixtures/` に置いて `npx vitest run src/infrastructure/pdf/PdfJsReader.fixture.test.ts` を動かすと、
1冊ごとに「150問すべて合格・冊の問題点なし」かを確かめる（置かなければ飛ばす。CI では常に飛ぶ）。
`tests/fixtures/` と `*.pdf` は `.gitignore` 済みで、**コミットしない・どこにも送らない**。失敗の表示は科目コード・番号・種類だけで、教材の文は出さない。

## 公開

`main` に入ると GitHub Actions（`.github/workflows/deploy.yml`）が教材チェック・lint・テスト・ビルドをしてから GitHub Pages に公開する。
最初に一度だけ、リポジトリの Settings → Pages → Build and deployment の Source を「GitHub Actions」にする。

アイコンを変えたときは `public/icons/icon.svg`・`icon-maskable.svg` を直し、`node scripts/render-icons.mjs` で PNG を作り直す。
