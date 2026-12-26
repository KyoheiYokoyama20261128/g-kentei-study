# CLAUDE.md

このリポジトリで作業するときの方針。要件は `docs/requirements.md`、詳しい設計は `docs/design.md` を参照すること。

## 最重要：教材の扱い

教材は「資格ブートキャンプ」の PDF 6冊（GK01〜GK06・900問）。個人の学習用で、**第三者への配布・公開・アプリへの無断収録は規約で禁止されている**。問題を追加するときにもとにする教科書（6冊の PDF とは別のもの。design.md 4.8）と、情報セキュリティマネジメント試験の過去問も「教材」に含め、同じルールで扱う。このリポジトリも公開サイト（GitHub Pages）も公開なので、どの作業でも次を守る。ほかのどのルールよりも優先する。

- **教材をリポジトリに一切入れない**。PDF、抽出した JSON・テキスト、問題文・選択肢・解説・分類（大分類・小分類）の名前、それらを言い換えたもの・一部を変えたものも入れない
  - 対象はリポジトリに残るものすべて: コード、テスト、テストの期待値、設計書、コミットメッセージ、プルリクエストの説明・コメント、Issue、スクリーンショット
  - エラーメッセージ・`console` の出力・解析の問題点の文言にも教材の文を入れない（問題 ID・番号と理由だけ。例「0042: 肢ごとの解説が3つ」）
- **教材の中身を外部のサービスに送らない**。解析はすべて端末の中（pdf.js）で行う。外部の API・解析サービス・エラー収集サービス・クラウドの AI は使わない。作業中に教材の中身を見ても（手元の fixture テストの出力など）、Web の検索・外部のツールに渡さない
- **テストとサンプル問題は、自作の架空の問題だけを使う**（`src/testing/fictionalTextbook.ts`・`src/dev/`。design.md 4.7）
- **実物の PDF は `tests/fixtures/` に置く**（`.gitignore` 済み）。実物を使うテストはファイルが無ければ `describe.skipIf` で飛ばす。期待値ファイルは作らない。失敗の表示に教材の文を出さない
- `*.pdf` は `.gitignore` 済み。**コミットの前に `npm run check:materials` を動かす**（CI でも最初に動き、PDF・教材名を含むデータファイル・抽出データらしいファイルがあれば失敗する。design.md 7.2）。チェックを弱める・外す変更はしない
- **教材データの書き出し・共有機能は作らない**。バックアップは学習記録（回答・ブックマーク）と設定だけで、問題は ID（`GK02-0003`）で参照する。問題文・解説を共有シート・クリップボード・外部に渡す機能も作らない
- **例外は2つだけ: 問題の追加（design.md 8.2 Q16）と、やさしい解説を書くこと（8.2 Q24）のために、利用者が会話で Claude に教材を見せること**。見せてもらった教材はその目的のためだけに使い、リポジトリ・コミット・プルリクエスト・Issue・Web の検索には写さない。アプリから外部に送らない決まりは変わらない
- **作った問題・やさしい解説もリポジトリに入れない**（教材を言い換えたものに当たる）。追加問題ファイル（`private/<記号>.gkq.json`。design.md 4.8）・やさしい解説ファイル（`private/<名前>.gke.json`。4.9）に書いてファイルとして利用者に渡し、利用者が端末で取り込む。`private/`・`*.gkq.json`・`*.gke.json` は `.gitignore` 済みで、教材チェックでも失敗する。問題と解説は自分の言葉で、初心者向けに書き、教材の文を長くそのまま写さない
- 教材が混ざった（コミットした・送った）と気づいたら、**作業を止めて利用者に知らせる**。消すコミットだけでは履歴に残る。履歴の書き換え・強制 push は利用者の指示があるまでしない
- 迷ったら「入れない・送らない」側にして、利用者に確認する

## プロジェクト概要
- G検定と情報セキュリティマネジメント試験（SG）の学習 Web アプリ（PWA）。ホームで資格を切り替える（design.md 4.10）。使うのは作者1人。iPhone の Safari の「ホーム画面に追加」で使う
- 公開先は GitHub Pages（`base: '/g-kentei-study/'`）。サーバー・ログインは持たない
- 教材の PDF を利用者が端末で取り込み、端末の中で解析・検証して IndexedDB に保存する。取り込んだ後はオフラインでも演習できる
- 第1段階: 取り込み・演習（即採点・解説）・出題条件・選択肢のシャッフル・続きから再開・回答の記録。第2段階: 間違いノート・ブックマーク・バックアップ・試験日と今日の目標。第3段階: 模試・学習診断・間隔をあけた復習（design.md 0.4）
- 参考にしたリポジトリ: mochimono-check（同じ作者の持ち物チェックアプリ）。考え方・書き方をそろえ、一部のファイルを写して使う（design.md 6章）。**mochimono-check は変更しない**

## 技術スタック
- TypeScript（strict）+ Vite + React
- ルーティング: HashRouter（GitHub Pages 対策）
- PWA: vite-plugin-pwa（`autoUpdate`。pdf.js はプリキャッシュしない）
- PDF: pdfjs-dist（取り込みの画面でだけ動的 import。補助ファイルは `vite.config.ts` のプラグインで `pdfjs/` に置く）
- 保存: IndexedDB（問題・回答・セッション・ブックマーク）、localStorage（設定だけ）
- テスト: Vitest（`TZ=Asia/Tokyo` 固定。IndexedDB は `fake-indexeddb`）、Playwright（通しのテスト）
- Lint: ESLint
- 状態管理ライブラリは使わない（Context + フック + リポジトリの購読）

## コマンド
- `npm run dev` 開発サーバー（`VITE_FAKE_PDF=1` で PDF の読み取りを架空の教材に差し替える）
- `npm test` テスト
- `npm run lint` Lint
- `npm run build` 本番ビルド（型チェック込み）
- `npm run e2e` 通しのテスト（Playwright。開発サーバーと、オフラインの確認用の本番ビルド（vite preview）を自分で立ち上げる。design.md 7.1）
- `npm run check:materials` 教材が混ざっていないかの確認（コミットの前に必ず。design.md 7.2）
- `npm run check:pack <ファイル>` 追加問題ファイル・やさしい解説ファイルの検証（取り込みと同じ検証。作ったファイルを利用者に渡す前に必ず。design.md 4.8・4.9）

## アーキテクチャ（レイヤー）
依存の向き: `ui → application → domain ← infrastructure`。依存の組み立ては `src/composition.ts` だけで行う。

- `src/domain/` ドメイン層。業務ルールは**必ずここに書く**
  - 問題（`Question`・`QuestionId`・`SubjectCode`・`Difficulty`・`ChoiceKey`・`ChoiceOrder`・`Textbook`）、解析と検証（`domain/textbook/`。`TextbookParser`・`TextbookValidator`）、学習記録（`Answer`・`LearningRecord`・学習診断の `LearningStats`）、出題（`QuizCriteria`・`QuestionSelector`・`QuizSession`）、模試（`MockExam`）
  - React・IndexedDB・localStorage・pdf.js・`window` などに依存しない純粋な TypeScript
  - `new Date()`・`Date.now()`・`Math.random()` を直接呼ばない。現在時刻は `now: Date`、ID は `IdGenerator`、乱数は `Random` を引数で受け取る（ESLint で禁止済み）
  - イミュータブル: 操作メソッドは新しいインスタンスを返す
  - リポジトリのインターフェース（`QuestionRepository`・`LearningRecordRepository`・`QuizSessionRepository`・`MockExamRepository`）もここに置く
- `src/application/` アプリケーション層。`TextbookImportService`・`QuizService`・`LearningService` などが「取得 → ドメイン操作 → 保存」の段取りだけを行う。業務ルールは書かない。変更操作は共有の `SerialExecutor` で1つずつ実行する
  - ブラウザ・ライブラリに依存する部分はインターフェース（`PdfReader`・`SettingsStore`）で受け取る
- `src/infrastructure/` 実装（`IndexedDb*Repository`・`InMemory*Repository`・`PdfJsReader`・`LocalSettingsStore`・DTO・migrations・`SystemClock` など）
- `src/ui/` React コンポーネント。**ビジネスロジックを持たせない**。サービスを呼び、ドメインの問い合わせメソッドで表示を決める。表示専用の整形は `ui/format/`
- `src/config/` 調整できる定数（科目名・問題数の選択肢・模試の設定・診断のしきい値・復習の間隔など）
- `src/dev/`・`src/testing/` は開発・テスト専用（架空の問題だけ。本番には出さない）

## 重要な設計ルール
- **解析は pdf.js に依存しない純粋な関数**（`domain/textbook/`）。pdf.js を触るのは `PdfJsReader` だけで、左上原点・y 下向き・pt の「文字の断片」に変えて渡す（design.md 4.2・4.3）
- 解析の手順は要件の「抽出の手順」どおり: 左右を先に分ける（ページ幅の 46%）→ 左の4桁の断片（x < 90）で番号 → 「次に来るはずの番号」だけ採る（年の誤認対策）→ 境目は番号の 14pt 上 → 右側は「正答：」の行で区切り、同じページの問題に上から順に当てる → 見出しと著作権表示を除く。数値は `textbookFormat.ts` の名前付きの定数にする
- **取り込みのたびに検証し、結果を画面に出す**（150問・0001〜0150 の欠番と重複なし・選択肢と肢ごとの解説が4つ・総合解説あり・【正】がちょうど1つで `正答：` と一致）。不合格の問題は保存しない（design.md 4.4・4.5）
- **再取り込みは同じ ID の問題の置き換え**（消さない）。学習記録は問題 ID で結びつくので残る
- 問題 ID は `GK02-0003` の形（科目コード＋4桁の番号）。追加した問題は `T1-0001`（追加問題ファイルの記号＋4桁の番号。科目は入れない。design.md 4.8）。SG の記号は `S1`（`S1-0001`）で、ID だけで資格が分かる
- **資格ごとに DB・設定（試験日など）・模試・バックアップを分ける**。違う資格のファイルは断る。資格で変わる値は `src/config/certifications.ts` に集め、画面に `if (sg)` を散らさない（design.md 4.10）
- **記録は回答（`Answer`）を追記するだけ**。正答率・間違いノート・復習の予定などは保存せず、回答の並びから導く（design.md 2.1）
- 選んだ肢は**教材の記号**（`ChoiceKey`: a〜d ＝ ア〜エ）で記録する。シャッフルした表示の順と振り直した記号は `ChoiceOrder` が持ち、セッションを始めたときに決めて保存する
- 演習の途中のセッションは1つだけ。回答を先に保存し、次にセッションを保存する（閉じても続きから再開できる）
- ID は `crypto.randomUUID()`、日時は UTC の ISO 8601 文字列で保存する
- リポジトリのメソッドは非同期（Promise）。UI は保存後に自分で取り直さず、`subscribe` の通知で更新する
- 保存形式を変えるときは IndexedDB の版（＝ `schemaVersion`）を上げ、`migrations.ts` にレコードの移行を足す。**バックアップの読み込みも同じ移行を使う**。アプリより新しい版のデータは読み書きせず「新しいバージョンのデータです」と出す（design.md 3.4）
- バックアップの読み込みは全置き換え。1件でも不正なら何も変更しない
- 「今日」の判定は端末ローカルのタイムゾーン（`LocalDate`）

## 保存（IndexedDB・localStorage）と同じドメインのアプリ
- mochimono-check と同じ `github.io` のドメインで公開するので、**ブラウザの保存領域は2つのアプリで共有される**（design.md 3.6）
- localStorage・sessionStorage のキー、IndexedDB の DB 名、BroadcastChannel の名前は**必ず `g-kentei-study:` で始める**。名前は `src/infrastructure/storageKeys.ts` に集める
- **全消去は使わない**: `localStorage.clear()`・`sessionStorage.clear()` は禁止（ESLint）。`indexedDB.deleteDatabase` は自分の DB にだけ。`caches.delete`・Service Worker の登録の一覧には触らない
- 問題と学習記録は IndexedDB（DB `g-kentei-study:main`。SG は `g-kentei-study:sg`）、設定など小さいものは localStorage（`g-kentei-study:settings:v1`）

## テスト方針
- ドメイン層のロジックには**必ずテストを書く**（新しいルール・メソッドを追加したら同時にテストも）
- **テストの問題はすべて架空のもの**。解析のテストは `src/testing/fictionalTextbook.ts` で、実物と同じ配置の文字の断片を作って行う
- 時刻が絡むテストは `now` を、乱数が絡むテストは決まった乱数（`SeededRandom`）を引数で注入して書く
- アプリケーション層は `InMemory*Repository` と固定の Clock・IdGenerator・Random でテスト
- IndexedDB の実装・Mapper・バックアップは、往復（保存 → 読み込みで同じになる）と、壊れたデータ・新しい版の扱いをテスト
- バックアップのテストで、書き出した JSON に問題の文の項目が無いことを確かめる
- テストファイルは対象と同じディレクトリに `*.test.ts`
- 画面をまたぐ主な流れは通しのテスト（`e2e/`、design.md 7.1）。PDF の読み取りは `FakePdfReader`（架空の教材）に差し替え、外部には接続しない。本番ビルドのオフラインのテストだけは、架空の教材をその場で PDF にして本物の pdf.js で読む
- 画面を足したら `e2e/a11y.spec.ts`（axe。ライトとダーク）にも足す

## UI 方針
- iPhone の片手・親指で操作する。主要な操作（次へ・始める・保存する）は画面下部の固定バー（`safe-area-inset-bottom` を考慮）。タップ領域は最小 48×48pt、選択肢は行全体がボタン
- 演習は1つの画面の中で問題を切り替える（1問ごとに画面遷移を挟まない）。［次へ］は解説を読み終えなくても押せる
- ホームの一番上は「続きから」
- 正誤は色だけでなく記号（○・✗）と文字でも示す。ダークモード対応
- 読みやすさを優先する（文字の大きさは設定で3段階、行間は広め、背景との濃さは 4.5:1 以上）
- 削除・バックアップの読み込みは確認ダイアログを出す
- UI の文言は日本語

## 進め方
- `docs/design.md` 7章「実装の順番」に沿って、プルリクエスト1つずつの大きさで進める
- 要件が変わったら `docs/requirements.md` を直す。設計と食い違う変更をするときは、先に `docs/design.md` を直し、`docs/changelog.md` に1行足す（設計書の冒頭には書かない）
- このファイルには守るルールだけを書き、細かい仕様は設計書に書いてそこを指す
- 未確定事項は `docs/design.md` 8.2「迷った点・確認したい点」を参照し、勝手に決めずに確認する
