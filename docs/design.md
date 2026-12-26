# G検定 学習アプリ 設計書

- 作成日: 2026-12-16
- 要件: `docs/requirements.md`（今後の要件の基準。要件が変わったらそちらを直す）
- 更新の履歴: `docs/changelog.md`（設計を変えたら、そこに1行足す）
- 守るルールの要約: `CLAUDE.md`（先頭の「教材の扱い」が最優先）
- 参考にしたリポジトリ: mochimono-check（同じ作者の持ち物チェックアプリ。考え方・書き方・ファイルの一部をそろえる。6章）
- 対象: 第1段階（取り込み・演習・記録・再開）を詳しく、第2段階・第3段階は差し替えられる形と要点まで。

> 本書の例に出てくる問題・分類・解説は、すべて架空のもの。教材の中身は本書にも書かない（CLAUDE.md）。

---

## 0. 概要

### 0.1 目的
G検定の受験勉強を、iPhone のすきま時間に片手で進める。手元の教材（PDF 6冊・900問の4択問題）をアプリに取り込み、1問ずつ解いて、解説をすぐ読めるようにする。記録から苦手を見つけ、試験日までに全問を回せるようにする。

### 0.2 前提
- 使うのは作者1人。iPhone の Safari で「ホーム画面に追加」して使う PWA
- 公開先は GitHub Pages（`https://<user>.github.io/g-kentei-study/`、Vite の `base: '/g-kentei-study/'`）。リポジトリもサイトも公開
- 技術: TypeScript（strict）+ Vite + React + HashRouter + vite-plugin-pwa、テストは Vitest と Playwright、Lint は ESLint
- 保存は端末の中だけ（問題と学習記録は IndexedDB、設定は localStorage）。サーバー・ログインは持たない
- 片手・親指で操作できる（主要な操作は画面下部）

### 0.3 教材の扱い（設計への反映）

教材は利用規約で第三者への配布・公開・無断収録が禁止されている。リポジトリもサイトも公開なので、設計で次のように守る（ルールの本文は CLAUDE.md の先頭）。

| ルール | 設計での守り方 |
|---|---|
| PDF・抽出した JSON・問題文・選択肢・解説をリポジトリに入れない | アプリは教材を1文字も持たずに公開する。教材は利用者が端末で PDF を選び、端末の中で解析して IndexedDB に保存する（4章）。`.gitignore` に `*.pdf` と `tests/fixtures/`。CI の教材チェック（7.2）で、PDF・教材名を含むデータファイル・大きなデータファイルが混ざっていたら失敗させる |
| 教材の中身を外部のサービスに送らない | 解析は pdf.js（端末内）で行う。通信は pdf.js 本体と補助ファイル（文字の対応表など）を自分のサイトから取るだけで、教材は送らない。外部の API・解析サービス・エラー収集サービスは使わない（エラーの「詳しい内容」も画面に出すだけで送らない。5.5） |
| テストとサンプル問題は自作の架空の問題だけ | 解析のテストは、架空の問題を実物と同じ配置で並べた「文字の断片」を作る補助（`src/testing/fictionalTextbook.ts`）で行う（4.7）。通しのテストと開発用のサンプルも架空の問題（`src/dev/`） |
| 実物の PDF を使うテストはファイルが無ければ skip | `src/infrastructure/pdf/PdfJsReader.fixture.test.ts` は `tests/fixtures/*.pdf` が無ければ `describe.skipIf` で飛ばす（CI では常に飛ぶ）。失敗の表示に教材の文を出さない（番号と理由だけ） |
| 教材データの書き出し・共有機能は作らない | バックアップは学習記録（回答・ブックマーク・設定）だけで、問題は ID（`GK02-0003`）で参照する（3.7）。問題の文を共有シート・クリップボードに渡す機能は作らない |
| 追加した問題もリポジトリに入れない | 問題を作るもとの教科書（6冊の PDF とは別のもの）も「教材」として同じルールで扱う。教科書をもとに Claude が作った問題は「追加問題ファイル」にして、利用者が端末で取り込む（4.8）。`*.gkq.json` と置き場所 `private/` は `.gitignore` 済みで、教材チェックでも止める |
| やさしい解説もリポジトリに入れない | 利用者が会話で見せた問題・解説から Claude が書いたやさしい解説は「やさしい解説ファイル」にして、利用者が端末で取り込む（4.9）。`*.gke.json` は `.gitignore` 済みで、教材チェックでも止める |
| エラー・ログにも教材を出さない | 解析の問題点は「問題番号＋理由」で表す（例「0042: 肢別の解説が3つ」）。`console` にも問題の文を出さない |

### 0.4 段階

| 段階 | 内容 | ねらい |
|---|---|---|
| 第1段階 | 教材の取り込み（検証つき）、演習（即採点・解説）、出題条件、選択肢のシャッフル、続きから再開、回答の記録 | これだけで勉強を始められる |
| 第2段階 | 間違いノート・ブックマーク、学習記録のバックアップ、試験日までの日数と今日の目標 | 毎日続ける・データを守る |
| 第3段階 | 模試モード、学習診断（次にやるべき分野）、間隔をあけた復習 | 本番に近づける・苦手をつぶす |
| 追加 | 問題の追加（6冊の PDF とは別の教科書をもとに、Claude が問題を作る。取り込み方は 4.8。PR 17） | 問題を増やす |
| 追加 | やさしい解説（会話で見せた問題・解説から Claude が初心者向けに書き、ファイルで取り込む。4.9。PR 27） | 初学者でも解説が分かる |
| 追加 | 資格の切り替え（情報セキュリティマネジメント試験も同じアプリで勉強できる。4.10。PR 35） | 次の資格の勉強に使う |
| 見送り | 端末間の同期、AI による追加解説、音声読み上げ | 差し替え口だけ用意する（8.3） |

### 0.5 レイヤー構成（全体像）

mochimono-check と同じく、依存の向きは「UI → アプリケーション → ドメイン ← インフラ」。依存の組み立ては `src/composition.ts` だけで行う。

```
┌──────────────────────────────────────────────────┐
│ UI層 (React)                                       │ 表示・入力の受け渡しだけ
│   pages / components / hooks / format              │
└────────────────┬─────────────────────────────────┘
                 │ 呼び出し
┌────────────────▼─────────────────────────────────┐
│ アプリケーション層                                   │ ユースケースの段取りだけ
│   TextbookImportService / QuizService /             │ （取得 → ドメイン操作 → 保存）
│   LearningService / BackupService / ...             │
│   PdfReader・SettingsStore（インターフェース）        │
└───────┬──────────────────────────┬───────────────┘
        │ 使う                      │ 使う（インターフェース経由）
┌───────▼──────────────────┐ ┌─────▼──────────────────────────────┐
│ ドメイン層（純粋な TS）      │ │ QuestionRepository                  │
│ Question / Answer /        │ │ LearningRecordRepository            │← ドメイン層に定義
│ LearningRecord /           │ │ QuizSessionRepository (interface)   │
│ QuizSession / MockExam /   │ └─────▲──────────────────────────────┘
│ QuestionSelector /         │       │ implements
│ TextbookParser（解析・検証）│ ┌─────┴──────────────────────────────┐
│ 業務ルールはここ             │ │ インフラ層                           │
└──────────────────────────┘ │  IndexedDb*Repository / InMemory*     │
                               │  PdfJsReader（pdfjs-dist）            │
                               │  LocalSettingsStore（localStorage）   │
                               └────────────────────────────────────┘
```

- ドメイン層は React・IndexedDB・localStorage・pdf.js・`window` に依存しない。
- 解析（`TextbookParser`）も pdf.js に依存しない純粋な関数で、ドメイン層に置く。pdf.js を触るのはインフラ層の `PdfJsReader` だけで、ページの「文字の断片と座標」だけを渡す（4.2）。

---

## 1. ディレクトリ構成

（第2段階）（第3段階）と書いたものは、その段階で足す。

```
g-kentei-study/
├── CLAUDE.md                     # 守るルール（先頭は「教材の扱い」）
├── README.md
├── docs/
│   ├── requirements.md           # 要件（今後の基準）
│   ├── design.md                 # 本書
│   └── changelog.md              # 設計の更新の履歴
├── scripts/
│   ├── check-no-materials.mjs    # 教材が混ざっていないかの確認（CI と手元。7.2）
│   ├── check-no-materials.test.ts
│   ├── render-icons.mjs          # アイコンの PNG を SVG から作り直す（アイコンを変えたときだけ手元で）
│   ├── check-pack.mjs            # 追加問題ファイルの検証（npm run check:pack。取り込みと同じ検証を Node で。4.8）
│   └── check-pack.test.ts
├── tests/
│   └── fixtures/                 # 実物の教材 PDF を置く場所（コミットしない。.gitignore 済み）
├── private/                      # 作った追加問題ファイルの置き場所（コミットしない。.gitignore 済み。4.8）
├── e2e/                          # 通しのテスト（Playwright。7.1）
│   ├── support.ts                # 時刻の固定・外部への通信を止める・架空の教材の準備
│   ├── fictionalPdf.ts           # 架空の教材を本物の PDF にする（本番ビルドのテスト用。その場で作り、ファイルにしない）
│   ├── home.spec.ts
│   ├── import.spec.ts
│   ├── quiz.spec.ts
│   ├── setup.spec.ts             # 出題条件・ホームの科目の一覧・設定（シャッフル・文字の大きさ）
│   ├── notebook.spec.ts          # 間違いノート（2回続けて正解で外れる）・ブックマーク・科目で絞る
│   ├── backup.spec.ts            # バックアップ（教材が入っていない・読み込みで戻る・別の端末・読めないファイル）
│   ├── studyPlan.spec.ts         # 試験日と今日の目標（済が増える・達成・前面に戻ったときと0時の切り替え・試験日の当日と過ぎた後）
│   ├── mockExam.spec.ts          # 模試（解く・問題の一覧・時間・結果）
│   ├── stats.spec.ts             # 学習診断
│   ├── calendar.spec.ts          # 学習カレンダー（PR 19）
│   ├── search.spec.ts            # 問題の検索（PR 24）
│   ├── sameMinor.spec.ts         # 同じ小分類を続けて解く（PR 25）
│   ├── unsure.spec.ts            # 「自信なし」の印（PR 20）
│   ├── pace.spec.ts              # 解くペース（平均の時間・時間がかかった問題。PR 21）
│   ├── repeated.spec.ts          # 同じ誤りの繰り返し（PR 22）
│   ├── examTrend.spec.ts         # 模試の得点の推移（PR 23）
│   ├── lapForecast.spec.ts       # 1周の見通し（PR 26）
│   ├── firstAttempt.spec.ts      # 実力の目安（PR 30）
│   ├── shortQuiz.spec.ts         # 5分だけ解く（PR 31）
│   ├── retract.spec.ts           # 押し間違いの取り消し（PR 32）
│   ├── review.spec.ts            # 間隔をあけた復習
│   ├── easyExplanations.spec.ts  # やさしい解説（取り込み・正答の記号の照らし合わせ・解説の一番上・削除。PR 27）
│   ├── terms.spec.ts             # 用語カード（PR 34）
│   ├── packs.spec.ts             # 問題の追加（追加問題ファイルの取り込み・出どころで絞る・「追加」の印・置き換え・記号の重なり・削除。PR 17）
│   ├── a11y.spec.ts              # アクセシビリティ（axe。主な画面とダイアログ・ライトとダーク。PR 16）
│   └── offline.spec.ts           # 本番ビルドでオフラインでも解ける・オフラインでは PDF を取り込めないと知らせる（PR 16）・追加問題ファイルは取り込める（PR 17）
├── public/
│   └── icons/                    # PWA のアイコン（自作。icon.svg・icon-maskable.svg から 192・512・maskable・apple-touch-icon 180・favicon の PNG を作る）
├── index.html
├── package.json
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json / tsconfig.e2e.json / tsconfig.test-node.json（Node で動かすテスト）
├── vite.config.ts                # base・PWA・pdf.js の補助ファイルの配置・版の ID・Vitest の設定
├── eslint.config.js              # レイヤーの依存・domain の禁止事項・保存領域の全消去の禁止
├── playwright.config.ts
├── .github/workflows/
│   ├── ci.yml                    # プルリクエストで 教材チェック → lint → test → build → e2e
│   └── deploy.yml                # main への push で 教材チェック → lint → test → build → GitHub Pages
└── src/
    ├── main.tsx                  # エントリ。新しい版の読み込み直し・永続化の依頼・組み立て・描画
    ├── App.tsx                   # ルーティング（HashRouter）
    ├── composition.ts            # 依存の組み立て（どの実装を使うかはここだけで決める）
    ├── vite-env.d.ts
    │
    ├── config/                   # 調整できる定数（画面・出題の既定値など）
    │   ├── subjects.ts           # 科目コードと科目名（GK01〜GK06。要件の一覧）・狭い場所に出す短い名前
    │   ├── quiz.ts               # 終わった演習を残す数・「すぐに解く」の問題数・出題条件の問題数の選択肢と既定の数
    │   ├── mockExam.ts           # （第3段階）模試の長さ（145問100分・58問40分・29問20分）・残り5分の知らせ・本番の1問あたりの時間（EXAM_PACE_MS。PR 21）・得点の推移の回数（PR 23）
    │   ├── reviewIntervals.ts    # （第3段階）間隔をあけた復習の間隔（1・3・7・14・30日）と、一度も間違えていない問題を確認するまでの日数（21日。PR 28）
    │   ├── diagnosisRules.ts     # （第3段階）学習診断の提案のしきい値（回答済み5問・正答率7割・初回の正答率5割（PR 33）・3つ・10問）と、実力の目安に出す週の数（8。PR 30）
    │   ├── backup.ts             # （PR 18）バックアップの知らせの日数（7日）
    │   ├── calendar.ts           # （PR 19）学習カレンダーの週の数（13）と色の段階のしきい値（1・10・20・40問）
    │   ├── search.ts             # （PR 24）問題の検索の文字数・一覧と演習の数・抜き出しの長さ
    │   ├── terms.ts              # （PR 34）用語カードの1回の語の数（20）
    │   └── studyPlan.ts          # （PR 26）1周の見通しのペースを数える日数（直近7日）・（PR 28）仕上げの期間（試験の直前10日）
    │
    ├── domain/                   # ドメイン層（純粋な TS）
    │   ├── shared/
    │   │   ├── Clock.ts          # 現在時刻の抽象
    │   │   ├── IdGenerator.ts    # ID 採番の抽象
    │   │   ├── Random.ts         # 乱数の抽象と shuffle（出題・選択肢の並べ替え）
    │   │   ├── LocalDate.ts      # 端末ローカルの年月日（今日の目標・復習の日付）
    │   │   └── errors.ts         # DomainError / ValidationError
    │   ├── question/
    │   │   ├── SubjectCode.ts    # 'GK01'〜'GK06'
    │   │   ├── QuestionId.ts     # 'GK02-0003'・追加した問題の 'T1-0001'
    │   │   ├── Difficulty.ts     # basic / standard / advanced（基礎・標準・応用）
    │   │   ├── ChoiceKey.ts      # 教材の記号 a〜d（ア〜エ）
    │   │   ├── ChoiceOrder.ts    # 表示の順（シャッフル）と表示の記号
    │   │   ├── Question.ts       # 問題（不変）
    │   │   ├── Textbook.ts       # 取り込んだ1冊の情報
    │   │   ├── ImportedPack.ts   # 取り込んだ追加問題ファイルの情報（packId・記号・名前・問題数。4.8）
    │   │   ├── questionPack.ts   # 追加問題ファイルの形式と検証・記号の重なり・次に作るファイルの記号（4.8）
    │   │   ├── EasyExplanation.ts           # やさしい解説（本文・ひとことポイント・用語。正答の記号で出すかを決める。4.9）
    │   │   ├── EasyExplanationRepository.ts # やさしい解説の保存のインターフェース（4.9）
    │   │   ├── easyExplanationFile.ts       # やさしい解説ファイルの形式と検証・JSON のファイルの種類の見分け（4.9）
    │   │   ├── QuestionSearch.ts # （PR 24）問題の検索（端末の中だけ）
    │   │   ├── TermDeck.ts       # （PR 34）用語カード（やさしい解説の用語をまとめる・めくる束）
    │   │   └── QuestionRepository.ts
    │   ├── textbook/             # 教材 PDF の解析と検証（pdf.js に依存しない）
    │   │   ├── PageText.ts       # ページの大きさと文字の断片の型
    │   │   ├── textbookFormat.ts # 形式の定数（左右の境目 46%・番号の x < 90・境目は番号の 14pt 上・150問…）
    │   │   ├── lineLayout.ts     # 断片を行にまとめる・行をつなげて文にする
    │   │   ├── labelMatch.ts     # 印（「正答：」「ア：」など）を詰めた形で探す・調査用の字の種類の並び
    │   │   ├── importIssues.ts   # 問題点・参考の種類（番号と種類だけ。文言は ui/format）
    │   │   ├── importPlan.ts     # 検証の結果 → 保存する冊の情報、同じ科目の冊
    │   │   ├── TextbookParser.ts # ページ → 問題の下書き
    │   │   └── TextbookValidator.ts # 下書き → 合格した問題と問題点の一覧
    │   ├── learning/
    │   │   ├── Answer.ts         # 1回の回答
    │   │   ├── LearningRecord.ts # 問題ごとの履歴と、そこから導く状態
    │   │   ├── LearningRecords.ts# 全問題分の記録（科目ごとの集計）
    │   │   ├── Bookmark.ts       # ☆（外しても消さずに bookmarked: false で残す）
    │   │   ├── AnswerMark.ts     # （PR 20）回答に付ける「自信なし」の印（外しても消さずに unsure: false で残す）と、取り消しの印（PR 32）
    │   │   ├── LearningRecordRepository.ts
    │   │   ├── StudyPlan.ts      # （第2段階）試験日までの日数・今日の目標
    │   │   ├── LapForecast.ts    # （PR 26）1周の見通し（直近のペース・終わる日・試験日との比べ）
    │   │   ├── FirstAttemptStats.ts # （PR 30）実力の目安（初めての回答だけの正答率。全体・科目・週ごと）
    │   │   ├── ReviewPolicy.ts   # （第3段階）間隔をあけた復習の予定（IntervalReviewPolicy）と復習の日が来た問題
    │   │   ├── LearningStats.ts  # （第3段階）学習診断の集計（科目と分野・難易度）と提案（recommend）
    │   │   ├── BackupReminder.ts # （PR 18）バックアップの知らせ
    │   │   └── StudyCalendar.ts  # （PR 19）学習カレンダー（日ごとの回答数・続いた日数）
    │   ├── quiz/
    │   │   ├── QuizCriteria.ts   # 出題条件
    │   │   ├── QuestionSelector.ts # 条件から問題を選ぶ（乱数は注入）
    │   │   ├── QuizSession.ts    # 出題順・現在位置・結果（再開）
    │   │   └── QuizSessionRepository.ts
    │   └── exam/                 # （第3段階）模試
    │       ├── MockExam.ts       # 制限時間・選んだ肢・見直すの印・採点（終わったときに結果を決めて持つ）
    │       ├── selectForMockExam.ts # 6科目から均等に選ぶ・出せる問題の数（mockExamPool）
    │       ├── MockExamTrend.ts  # 得点の推移・直近の回の科目ごと（PR 23）
    │       └── MockExamRepository.ts
    │
    ├── application/              # アプリケーション層（段取りだけ）
    │   ├── errors.ts             # UserFacingError（画面にそのまま出してよいエラー）
    │   ├── SerialExecutor.ts     # 変更操作を1つずつ実行
    │   ├── settings/SettingsStore.ts # 設定の型・既定値・インターフェース（実装は infrastructure/settings）
    │   ├── import/
    │   │   ├── PdfReader.ts      # PDF → ページの文字の断片（実装は PdfJsReader）
    │   │   ├── importErrors.ts   # FileReadError・PdfLibraryLoadError
    │   │   └── TextbookImportService.ts
    │   ├── explanations/
    │   │   └── EasyExplanationService.ts # やさしい解説ファイルの検証・保存・一覧・すべて消す（4.9）
    │   ├── quiz/QuizService.ts
    │   ├── learning/LearningService.ts # ホームの集計・問題の詳細・（第2段階）ブックマーク・間違いノート・（第3段階）学習診断・復習の日
    │   ├── learning/SkippedRecordsService.ts # 読み込めなかった（壊れた）レコードの報告をまとめる（3.3）
    │   ├── backup/BackupService.ts / BackupSerializer.ts # 書き出し・検証してからの全置き換え（形式は BackupSerializer の実装に任せる）
    │   └── exam/MockExamService.ts # （第3段階）模試の始める・選ぶ・移る・終了して採点（回答を学習記録へ）
    │
    ├── infrastructure/
    │   ├── pdf/
    │   │   ├── PdfJsReader.ts    # pdfjs-dist（取り込みの画面でだけ動的 import）
    │   │   ├── pdfCoordinates.ts # pdf.js の座標 → 左上原点・y 下向き・pt の断片（4.2）
    │   │   ├── PdfJsReader.node.test.ts    # テストの中で作った小さな PDF を本物の pdf.js で読む
    │   │   └── PdfJsReader.fixture.test.ts # 実物（tests/fixtures/）があるときだけ
    │   ├── indexeddb/
    │   │   ├── idb.ts            # IndexedDB の薄いラッパー（Promise 化・接続の開き直し）
    │   │   ├── database.ts       # DB 名・版・ストアの作成と更新（3.2・3.4）
    │   │   ├── IndexedDbQuestionRepository.ts
    │   │   ├── IndexedDbEasyExplanationRepository.ts # やさしい解説（easyExplanations ストア。版3。4.9）
    │   │   ├── IndexedDbLearningRecordRepository.ts
    │   │   ├── IndexedDbQuizSessionRepository.ts
    │   │   ├── IndexedDbMockExamRepository.ts # sessions ストアの kind: 'mock'
    │   │   ├── recordLabel.ts    # 壊れたレコードのログに出す名前（ID だけ）
    │   │   └── changeChannel.ts  # 別タブへの変更通知（BroadcastChannel）
    │   ├── repository/           # InMemory*Repository（テスト・開発用）・並び順と保存の前の確かめ（questionOrder.ts・sessionOrder.ts）
    │   ├── serialization/        # Mapper（QuestionMapper・AnswerMapper・QuizSessionMapper・MockExamMapper・BookmarkMapper・AnswerMarkMapper）・migrations・fieldReaders・errors
    │   ├── settings/LocalSettingsStore.ts   # localStorage の1キー
    │   ├── backup/BackupFileGateway.ts    # 共有シート・ダウンロード・ファイルの選択（mochimono-check からそのまま）
    │   ├── backup/JsonBackupSerializer.ts # バックアップの JSON（IndexedDB と同じレコードの形・同じ移行。3.7）
    │   ├── storageKeys.ts        # 保存の名前（すべて `g-kentei-study:` で始まる。3.6）
    │   ├── persistentStorage.ts  # 保存領域の永続化を頼む
    │   ├── SystemClock.ts / UuidGenerator.ts / MathRandom.ts
    │
    ├── dev/                      # 開発・通しのテスト専用（本番ビルドには入らない）
    │   ├── FakePdfReader.ts      # どの PDF を選んでも架空の教材の断片を返す（VITE_FAKE_PDF=1。中身の文字で冊の形を選べる。7.1）
    │   └── fictionalSamples.ts   # 架空の問題を数問
    ├── testing/                  # テストの補助
    │   ├── fictionalTextbook.ts  # 架空の教材を実物と同じ配置の断片にする（4.7）
    │   ├── fictionalPack.ts      # 架空の追加問題ファイル（テストの中で文字列として作る。4.8）
    │   ├── fictionalEasyExplanations.ts # 架空のやさしい解説ファイル（テストの中で文字列として作る。4.9）
    │   ├── minimalPdf.ts         # テストの中で小さな PDF を作る（フォントは埋め込まない。4.7）
    │   ├── SeededRandom.ts       # 決まった乱数
    │   ├── fakes.ts              # 固定の Clock・IdGenerator など
    │   ├── FakeBroadcastBus.ts   # BroadcastChannel の偽物（ほかのタブへの通知のテスト）
    │   ├── answers.ts / quizSessions.ts / mockExams.ts / InMemorySettingsStore.ts # 架空の問題への回答・演習・模試・設定
    │   └── *RepositoryContract.ts # リポジトリの約束のテスト（問題・学習記録・演習・模試。IndexedDb・InMemory の両方で動かす）
    │
    └── ui/
        ├── pages/
        │   ├── HomePage.tsx          # S1
        │   ├── QuizSetupPage.tsx     # S2
        │   ├── QuizPage.tsx          # S3（1つの画面の中で問題を切り替える）
        │   ├── QuizResultPage.tsx    # S4
        │   ├── QuestionDetailPage.tsx# S5
        │   ├── ImportPage.tsx        # S6（開いたときに読み込む）
        │   ├── SettingsPage.tsx      # S7（開いたときに読み込む）
        │   ├── NotebookPage.tsx      # S8 間違いノート・ブックマーク（タブと科目は URL に入れる）
        │   ├── NotFoundPage.tsx
        │   ├── MockExamSetupPage.tsx # S9（第3段階。ここから3つは開いたときに読み込む）
        │   ├── MockExamPage.tsx      # S10（1つの画面の中で問題を切り替える。問題の一覧は D2 の MockExamGridSheet）
        │   ├── MockExamResultPage.tsx# S11
        │   ├── StatsPage.tsx         # S12 学習診断（第3段階。開いたときに読み込む）
        │   ├── CalendarPage.tsx      # S13 学習カレンダー（PR 19。開いたときに読み込む）
        │   └── SearchPage.tsx        # S14 問題の検索（PR 24。語は URL に入れる）
        ├── components/
        │   ├── ChoiceButton.tsx      # 選択肢の行（行全体がボタン。答えた後は ○ 正解・✗ あなたの回答・教材の記号。模試では ✓ 選んだ答え）
        │   ├── AnswerVerdict.tsx     # ○ 正解 / ✗ 不正解（色・記号・文字。読み上げの文）
        │   ├── RepeatedChoiceNote.tsx # 同じ誤りの肢を選んだときの知らせ（S3。PR 22）
        │   ├── ExplanationList.tsx   # 肢ごとの解説・総合解説（読む順。一番上にやさしい解説。5.3 S3）
        │   ├── ContinueCard.tsx / QuickStartCard.tsx / ReviewCard.tsx（今日の復習）/ StudyGoalCard.tsx（試験までの日数と今日の目標）/ MockExamCard.tsx（模試）/ StatsCard.tsx（学習診断）/ CalendarCard.tsx（学習カレンダー。PR 19）/ TodayMenuCard.tsx（今日のメニュー。PR 18）/ BackupReminderCard.tsx（バックアップの知らせ。PR 18）/ SubjectCard.tsx / ProgressBar.tsx
        │   ├── MockExamGridSheet.tsx # D2 問題の一覧（番号の格子）
        │   ├── MockExamTrendChart.tsx # S9 の正答率の推移のグラフ（PR 23）
        │   ├── BookmarkButton.tsx    # ヘッダーの ☆（S3・S5。押した値をすぐ見せ、保存の通知で読み直す）
        │   ├── Chips.tsx             # 複数選べるチップ（ToggleChips）・1つを選ぶチップ（ChoiceChips。ラジオボタン）・画面の中のタブ（SegmentedControl）
        │   ├── ImportReportView.tsx  # 取り込みの冊ごとの結果（✓ ⚠ ？ ✗・番号と理由・科目の選択・同じ科目）
        │   ├── PackReportView.tsx    # 取り込みの追加問題ファイルごとの結果（ID と理由・記号の重なり。4.8）
        │   ├── EasyExplanationReportView.tsx # 取り込みのやさしい解説ファイルごとの結果（ID と理由。4.9）
        │   ├── EasyExplanationView.tsx       # 解説の一番上のやさしい解説（4.9）
        │   ├── QuestionMeta.tsx      # 問題の上の小さな行（科目・大分類・難易度。追加した問題は「追加」の印）
        │   ├── LoadError.tsx / DataVersionScreen.tsx # 読み込めない（新しい版のデータ・保存できない）・ほかのタブが新しい版で開いた
        │   ├── Modal.tsx / ConfirmDialog.tsx / StartQuizConfirm.tsx（新しく始めますか？）/ BottomActionBar.tsx / PageHeader.tsx
        │   ├── ErrorBoundary.tsx / ErrorDetails.tsx / StatusMessage.tsx / icons.tsx
        ├── format/                   # 表示専用の整形（割合・時間・問題点の文言・難易度の名前など。演習・結果・詳細・出題条件の文言は quiz.ts、ホームは home.ts、間違いノート・ブックマークは notebook.ts、バックアップは backup.ts、試験日と今日の目標は studyPlan.ts、模試は mockExam.ts、学習診断は stats.ts、追加問題ファイルの検証の結果は packReport.ts・やさしい解説ファイルは easyExplanationReport.ts（check:pack と共用）、問題の検索は search.ts）
        ├── hooks/                    # useActiveQuiz（途中の演習と今の問題）・useActiveMockExam（途中の模試と問題）・useRemainingMs（模試の残り時間。1秒ごとと前面に戻ったとき）・useLoad（読み込みと変更の通知での読み直し）・useTextbooks・useElapsed（elapsedTimer.ts）・useFontSizeSetting（文字の大きさを html に）・useNow（0時と前面に戻ったときに「今日」を切り替える。msUntilNextLocalMidnight.ts）・useStartQuiz（S2・S8・S12 から演習を始める。途中の演習があれば確認）・useEasyExplanation（その問題に出すやさしい解説。4.9）など。importBooks.ts（取り込みの画面の状態）・quizSetup.ts（出題条件の初期値）
        ├── staleVersion.ts           # 新しい版の公開後に一度だけ読み込み直す
        ├── ServiceContext.tsx
        └── styles/                   # tokens.css（色・文字の大きさ・ダークモード）・base.css・components.css
```

- テストは対象と同じ場所に `*.test.ts`（mochimono-check と同じ）。
- `domain/` から `application/` `infrastructure/` `ui/` と React を import することは ESLint（`no-restricted-imports`）で禁止する。
- `domain/` では引数なしの `new Date()`・`Date.now()`・`Math.random()`（`no-restricted-syntax`）と `window` `localStorage` `indexedDB` `document` `navigator` `crypto`（`no-restricted-globals`）も禁止する。現在時刻は `now`、ID は `IdGenerator`、乱数は `Random` で外から渡す。
- `application/` から `ui/` `infrastructure/` を import することも禁止する（テストを除く）。
- 全体で `localStorage.clear()`・`sessionStorage.clear()` を禁止する（`no-restricted-properties`。3.6）。

---

## 2. ドメインモデル

### 2.1 設計方針
- **イミュータブル**: 操作メソッドは自身を変えず、新しいインスタンスを返す（mochimono-check と同じ）。
- **時刻・ID・乱数は引数で渡す**: `now: Date`・`IdGenerator`・`Random` を外から受け取る。ドメイン層は `new Date()`・`Math.random()` を呼ばない。
- **記録は「回答」だけを追記し、状態は導出する**: 正答率・間違いノートに入っているか・復習の予定日などは保存せず、回答（`Answer`）の並びから計算する。mochimono-check の「チェック済みは保存せず `checkedAt` から導く」と同じ考え方で、ルールを変えてもデータの移行が要らず、バックアップ・将来の同期は回答の和集合で済む（8.1）。ブックマークと「自信なし」の印（PR 20）は回答とは別に持つ印で、回答は書き換えない。
- **教材の記号と表示の記号を分ける**: 選んだ肢は教材の記号（`ChoiceKey`。元のア〜エ）で記録する。シャッフルした表示の順と、振り直した表示の記号は `ChoiceOrder` が持つ。設定を変えても記録の意味は変わらない。
- **問題は不変**: 取り込んだ問題は書き換えず、再取り込みで同じ ID のものを置き換える。

### 2.2 問題（`domain/question/`）

#### `SubjectCode`（型）
G検定の `'GK01'`〜`'GK06'`（`TEXTBOOK_SUBJECT_CODES`）と、情報セキュリティマネジメント試験の `'SG01'`〜`'SG06'`（`SG_SUBJECT_CODES`。4.10。PR 35）。`SUBJECT_CODES`（両方を並び順どおりに並べた配列。その資格の科目は `subjectsOf(certification)`）と `isSubjectCode(text)` を持つ。科目名は表示用の設定 `src/config/subjects.ts`（要件の一覧どおり。短い名前も持つ。例: GK02 → 「機械学習・数理統計」／短い名前「機械学習」）。

#### `QuestionId`（値。ブランド付きの文字列）
- 形: 教材の PDF の問題は `GK02-0003`（科目コード＋`-`＋4桁の番号）。追加した問題（4.8）は `T1-0001`（追加問題ファイルの記号＋`-`＋4桁の番号）で、科目は ID に入れない（作った後で科目を直しても ID が変わらず、記録が切れないように）。IndexedDB のキー・`Map` のキーにそのまま使えるよう、中身は文字列にする（`string & { __brand }`）。
- `QuestionId.of(subject, number)` / `QuestionId.added(code, number)`（追加した問題。PR 17）/ `QuestionId.parse(text)`（どちらの形でもなければ `ValidationError`）/ `QuestionId.isAdded(id)` / `QuestionId.subjectOf(id)`（教材の問題の科目。追加した問題は `null`）/ `QuestionId.codeOf(id)`（`GK02`・`T1`）/ `QuestionId.numberOf(id)` / `QuestionId.compare(a, b)`（教材の問題が先で科目 → 番号、追加した問題は記号の数字 → 番号の順）/ `QuestionId.spreadIndex(id, groups)`（ID だけで決まる組。続いた番号は順に別の組になる。試験前の復習を日ごとに分けるのに使う。PR 28）。
- 記号の形は `T`（G検定）か `S`（情報セキュリティマネジメント試験。PR 35）と 1〜999 の数字（`T1`・`S12`。`T0`・`T01` は不可。`isPackCode`）。

#### `Difficulty`（型）
`'basic' | 'standard' | 'advanced'`。教材の「基礎」「標準」「応用」に対応する（`difficultyFromLabel(label)`。画面の名前は `ui/format`）。

#### `ChoiceKey`（型）
`'a' | 'b' | 'c' | 'd'`。教材の記号ア・イ・ウ・エに対応する（`CHOICE_KEYS`、`choiceKeyFromLabel('ア')`）。記録・解説の対応づけは常にこれで行う。

#### `ChoiceOrder`（値）

責務: 1問の選択肢の表示の順と、表示の記号（ア〜エを表示の順に振り直したもの）。

| メソッド | 説明 |
|---|---|
| `static identity(): ChoiceOrder` | 教材の順（a, b, c, d） |
| `static shuffled(random: Random): ChoiceOrder` | 並べ替えた順（Fisher–Yates） |
| `static parse(text): ChoiceOrder` | 保存形式 `"cabd"` から。4つの記号がちょうど1回ずつでなければ `ValidationError` |
| `keys: readonly ChoiceKey[]` | 表示の順に並べた教材の記号 |
| `labelOf(key): 'ア' \| 'イ' \| 'ウ' \| 'エ'` | 表示の記号（振り直した記号） |
| `keyAt(index): ChoiceKey` | 表示の位置 → 教材の記号 |
| `isIdentity(): boolean` | 並べ替えていないか（教材の記号を併記するかの判断に使う。8.2 Q4） |
| `toString(): string` | `"cabd"` |

#### `Question`（不変のエンティティ）

責務: 取り込んだ1問。中身の整合性（選択肢が4つ・正答が選択肢のどれか）を作るときに確かめる。

| プロパティ | 型 | 説明 |
|---|---|---|
| `id` | `QuestionId` | `GK02-0003`・`T1-0001` |
| `subject` | `SubjectCode` | 追加した問題は、ファイルに書いた科目（ID には入れない） |
| `number` | `number` | 冊の中の番号（1〜150）。追加した問題はファイルの中の番号（ID の4桁） |
| `majorCategory` | `string` | 大分類（教材の文字のまま） |
| `minorCategory` | `string` | 小分類（教材の文字のまま） |
| `difficulty` | `Difficulty` | |
| `stem` | `string` | 問題文 |
| `choices` | `readonly Choice[]` | 教材の順（a〜d）。`Choice = { key, text, explanation }` |
| `correctKey` | `ChoiceKey` | 正答 |
| `overallExplanation` | `string` | 総合解説 |
| `syllabusNote` | `string \| null` | 「対象：」の行（シラバスの版と基準日）。教材の PDF の問題は必ずある。追加した問題は無くてもよい |
| `reference` | `string \| null` | 追加した問題の、もとにした箇所（教科書の章・節・ページ。4.8）。教材の PDF の問題は `null` |
| `source` | `'textbook' \| 'added'` | 出どころ（教材の PDF／追加問題ファイル。4.8） |

| メソッド | 説明 |
|---|---|
| `static create(params): Question` | 検証して作る（選択肢が a〜d の4つ、文が空でない、ID と科目・番号が合う）。合わなければ `ValidationError`。追加した問題（`source: 'added'`）は ID が `T1-0001` の形で番号が合うこと、`reference` が空でないことも確かめる（PR 17） |
| `isCorrect(key): boolean` | |
| `choice(key): Choice` | |
| `explanationsInReadingOrder(chosen, order): ExplanationBlock[]` | 採点後に出す解説の順（選んだ肢 → 正解の肢 → 総合解説 → 残りの肢。正解を選んだら選んだ肢＝正解の肢を1回だけ。5.3 S3）。順を決めるのは業務ルールなのでドメインに置く。`ChoiceOrder` と同じ 7章 #7 で足す |
| `toSnapshot()` | 保存用のプレーンなオブジェクト |

- 分類（大分類・小分類）の名前は教材の中身なので、アプリのコードには持たない。取り込んだ問題から集めて画面に出す（`LearningRecords` の集計・診断）。
- 数式は `(X^TX)^{-1}` のような文字のまま持ち、第1段階はそのまま表示する（第2段階以降に見やすく整える余地は `ui/components/MathText` で差し替える）。

#### `Textbook`（取り込んだ1冊の情報）

| プロパティ | 型 | 説明 |
|---|---|---|
| `subject` | `SubjectCode` | キー |
| `questionCount` | `number` | 保存した問題の数 |
| `importedAt` | `Date` | 最後に取り込んだ日時 |
| `fileName` | `string` | 選んだファイルの名前（この端末の中だけ。画面の「取り込み済み」に出す） |
| `problemCount` | `number` | 取り込みのときに不合格だった問題の数（0 なら全問合格） |

#### `ImportedPack`（取り込んだ追加問題ファイルの情報。PR 17）

| プロパティ | 型 | 説明 |
|---|---|---|
| `packId` | `string` | キー（ファイルの UUID。小文字にそろえる） |
| `code` | `string` | 記号（`T1`。取り込み済みのファイルの中で重ならない） |
| `title` | `string` | ファイルの名前（`title`。設定の画面に出す） |
| `questionCount` | `number` | 保存した問題の数 |
| `problemCount` | `number` | 不合格だった問題の数 |
| `importedAt` | `Date` | 最後に取り込んだ日時 |

追加問題ファイルの形式と検証（`questionPack.ts`）は 4.8。

#### 問題の検索（`QuestionSearch.ts`。PR 24）
- `searchQuestions(questions, query, { minLength }): SearchHit[]`。端末の中の問題だけを探す（外には送らない。探した語も保存しない）。
- 探す欄は問題文・選択肢・肢ごとの解説・総合解説・分類（大分類と小分類）・問題 ID（8.2 Q21）。比べるときは1文字ずつ NFKC で正規化し（全角の英数字と半角・半角カナと全角をそろえる）、英字の大文字・小文字をそろえ、空白・改行は無視する（行をまたぐ語も当たる）。
- 語は空白で区切り、すべての語を含む問題を当たりにする（語ごとに別の欄でもよい）。語の文字数の合計が `minLength`（`SEARCH_MIN_LENGTH`＝2。`src/config/search.ts`）未満なら探さない（1文字では助詞などでほぼすべてに当たるため）。`searchTerms`・`isSearchable` も出す。
- 結果は問題 ID の順（科目 → 番号、追加した問題は後）。当たった箇所（`SearchMatch`: 欄・肢（教材の記号）・欄の文・もとの文の位置）は最初の語を、問題文 → 選択肢 → 肢ごとの解説 → 総合解説 → 分類 → 問題 ID の順に探して最初に見つかったところ。位置は正規化の前の文に戻す（画面で前後を抜き出して印を付けるため）。

### 2.3 教材の解析と検証（`domain/textbook/`）

詳しい手順は 4.3・4.4。ここでは型と関数だけ。

```ts
/** 文字の断片（pdf.js の1つの文字列）。座標はページの左上が原点、y は下向き、単位は pt。x・y は文字の基準線の左端 */
export interface TextFragment { text: string; x: number; y: number; width: number; height: number }
/** 1ページ分 */
export interface PageText { pageNumber: number; width: number; height: number; fragments: readonly TextFragment[] }

/** ページ → 問題の下書き（読めた欄だけ埋める）と、冊の単位の問題点 */
export function parseTextbook(pages: readonly PageText[], hint: { fileName: string }): ParsedTextbook;

export interface ParsedTextbook {
  subject: SubjectCode | null;          // 見出し → ファイル名の順に探す（4.3。8.2 Q1）
  drafts: readonly QuestionDraft[];     // 番号の順
  bookIssues: readonly BookIssue[];     // 欠番・重複・問題が0件など
}

/** 下書きを検証し、合格した問題（Question）と問題点を返す。subject は画面で選び直したものを渡せる */
export function validateTextbook(parsed: ParsedTextbook, subject: SubjectCode): TextbookReport;

export interface TextbookReport {
  subject: SubjectCode;
  expectedCount: 150;
  foundCount: number;                   // 番号が見つかった問題の数
  questions: readonly Question[];       // 合格した問題
  problems: readonly QuestionProblem[]; // { number, kind }（例: 42, 'explanation-count'）
  bookIssues: readonly BookIssue[];
  notes: readonly ReportNote[];         // 参考（難易度の内訳が 45・75・30 でない、など。保存は止めない）
  isComplete(): boolean;                // 150問すべて合格で、冊の問題点が無い
  failedNumbers(): number[];            // 不合格だった問題の番号（番号の順・重複なし）
}
```

- `QuestionDraft` は「番号、分類の行、問題文、選択肢（記号と文）、正答の記号、肢ごとの解説（記号・正誤の印・文）、総合解説、対象」を、読めなかった欄は `null` で持つ。
- 問題点の種類（`kind`）は文字列の定数で持ち、日本語の文言は `ui/format/importProblemText.ts` で付ける。**問題点に教材の文は入れない**（番号と種類だけ）。

### 2.4 学習記録（`domain/learning/`）

#### `Answer`（1回の回答。不変）

| プロパティ | 型 | 説明 |
|---|---|---|
| `id` | `string` | UUID |
| `questionId` | `QuestionId` | |
| `chosenKey` | `ChoiceKey` | 選んだ肢（教材の記号） |
| `isCorrect` | `boolean` | 答えたときの正誤（後で問題を取り込み直しても、そのときの結果を残す） |
| `answeredAt` | `Date` | |
| `elapsedMs` | `number` | 所要時間（問題を表示してから選ぶまで。アプリが裏にいた時間は除く。上限 `ELAPSED_MAX_MS`＝10分で切る） |
| `mode` | `'practice' \| 'mock'` | どこで答えたか（模試は第3段階） |
| `sessionId` | `string \| null` | 演習・模試の ID |

`Answer.create({ id, question, chosenKey, now, elapsedMs, mode, sessionId })` は `question.isCorrect(chosenKey)` で正誤を決め、所要時間を 0〜上限に丸める。

#### `LearningRecord`（問題ごとの履歴と、そこから導く状態）

責務: 1問の回答の並び（時刻順）とブックマーク・「自信なし」の印（PR 20）から、状態を導く。保存はしない（毎回作る）。

「自信なし」の印を付けた正解は、間違いノート・復習（`ReviewPolicy`）では**間違いと同じに扱う**。正答率（最新の回答が正解か）・正解の回数・模試の点では正解のまま（回答の `isCorrect` は変えない）。

| メソッド | 説明 |
|---|---|
| `static of(questionId, answers, bookmark?, marks?)` | 回答を時刻順に並べて持つ（ほかの問題のブックマーク・印なら `ValidationError`。同じ回答の印が2つあれば `updatedAt` の新しいほう） |
| `withAnswer(answer)` / `withBookmark(bookmark)` / `withMark(mark)` | 回答・ブックマーク・印を足した（置き換えた）新しい記録 |
| `isUnsure(answerId): boolean` / `isConfidentlyCorrect(answer): boolean` | その回答に「自信なし」の印が付いているか / 正解で印が無いか（PR 20） |
| `isAnswered(): boolean` | 1回以上答えたか |
| `attemptCount()` / `correctCount()` | 回数 |
| `latest(): Answer \| null` / `isLatestCorrect(): boolean` | 最新の回答（科目の正答率に使う。8.2 Q12） |
| `first(): Answer \| null` | 初めての回答（実力の目安に使う。PR 30） |
| `firstAnsweredAt(): Date \| null` | 初めて答えた日時（今日の目標に使う） |
| `consecutiveCorrect(): number` | 最新から数えた連続正解の数（「自信なし」の正解は数えず、そこで途切れる。PR 20） |
| `hasMistake(): boolean` | 一度でも間違えたか（「自信なし」で答えたことも含む。PR 20） |
| `isInMistakeNotebook(): boolean` | 間違いノートに載っているか。一度でも間違え（「自信なし」の正解を含む）、その後の自信ありの正解が `MISTAKE_GRADUATION_STREAK`（2）回未満（2回連続で正解したら卒業。同じ日の2回でもよい。また間違えたら・自信なしで答えたら戻る。8.2 Q7） |
| `isBookmarked(): boolean` | ☆ が付いているか（外したブックマークは付いていない） |
| `isSlowCorrect(slowAfterMs): boolean` | 時間がかかった問題か（PR 21）。最新の回答が正解で、所要時間がしきい値（科目ごと。`slowAnswerMsOf`。G検定は60秒。4.10）より長い。間違えた問題は間違いノートに入るので入れない。次に60秒以内で正解すれば外れ、間違えても外れる（8.2 Q18） |
| `totalElapsedMs(): number` | すべての回答の所要時間の合計（学習診断の平均。PR 21） |
| `wrongCountOf(key): number` | その肢（教材の記号）を選んで間違えた回数（PR 22） |
| `repeatedMistakes(): { key, count }[]` | 同じ肢を `REPEATED_MISTAKE_COUNT`（2）回以上選んで間違えた肢。回数の多い順（同じなら教材の記号の順）。PR 22 |
| `hasRepeatedMistake(): boolean` | 同じ誤りを繰り返した問題か（PR 22）。間違いノートに載っていて、`repeatedMistakes` が1つ以上。間違いノートを卒業すると外れ、また間違えると戻る（8.2 Q19） |

#### `LearningRecords`（全問題分）
- `static from(answers, bookmarks, marks)`、`of(id)`（記録が無ければ空の記録）。印は問題ごとにまとめて渡す（回答の無い問題の印は使わない。PR 20）。同じ問題のブックマークが2つあれば `updatedAt` の新しいほう（同じ時刻なら後のほう）を使う（将来の同期で後勝ちにするため）。
- `overview(questions): LearningOverview` … 科目ごとの「取り込んだ問題数・回答済みの問題数・最新の回答が正解の問題数」と全体の合計。ホームの科目の一覧に使う。
- `latestAccuracy(counts)` … 正答率（回答済みの問題のうち、最新の回答が正解の割合。0〜1。答えていなければ `null`。8.2 Q12）。
- `notebook(questions): Notebook` … 間違いノートとブックマークの一覧（`{ mistakes, bookmarks }`。それぞれ `{ question, record }` の並びで、渡した問題の順。いまある問題だけ）。S8 とホームの「今日の復習」に使う。

#### `Bookmark`（第2段階）
`{ questionId, bookmarked: boolean, updatedAt: Date }`。外したときも消さずに `bookmarked: false` で残す（将来の同期で「後から外した」が分かるように。8.3）。`Bookmark.create(questionId, bookmarked, now)`・`restore(snapshot)`（保存したものを読むとき。日時と真偽を確かめる）・`toSnapshot()`。

#### （PR 20）`AnswerMark`（「自信なし」の印）
`{ answerId, questionId, unsure: boolean, updatedAt: Date }`。**回答は書き換えない（追記だけ。2.1）ので、印は回答とは別に回答ごとに1つ持つ**。外したときも消さずに `unsure: false` で残す（ブックマークと同じく `updatedAt` の後勝ち）。`AnswerMark.create({ answerId, questionId, unsure, now })`・`restore(snapshot)`・`toSnapshot()`・`latestMarks(marks)`（回答ごとに後から更新したもの）。
- （PR 32）押し間違えた回答の取り消しも、この印の `retracted: boolean` で表す。**回答は消さず**（追記だけ。2.1）、`withoutRetracted(answers, marks)` で除く。リポジトリの `findAnswers`・`findAnswersOf` が除いて返すので、正答率・間違いノート・復習・今日の目標・カレンダー・履歴・実力の目安・バックアップの回答のどこにも数えない。`setUnsure` は `retracted` を変えない。
- 演習（S3）で答える前にも後にも付け外しできる。答える前に押したら回答と一緒に保存する。模試には付けない。

#### （第2段階）`StudyPlan`（試験日までの日数と今日の目標）
- `StudyPlan.of(examDate: LocalDate, finalDays: number)`（`finalDays` は仕上げの期間。`src/config/studyPlan.ts` の `FINAL_REVIEW_DAYS` = 10）。試験日は設定から作り、保存はしない。
- `daysLeft(today)`: 今日から試験日の前日までの日数（今日を含む。試験日の前日なら 1、当日は 0、過ぎていれば負）。
- `todayGoal(today, questionIds, records): TodayGoal`: 対象はいま取り込んである問題（`questionIds`。重なりは1問）。`records.of(id).firstAnsweredAt()` の端末ローカルの日付が今日より前の問題を「答えた問題」、それ以外を「今日の0時の時点で未回答」と数え、そのうち今日はじめて答えたもの（初めて答えた日が今日以降）を「済」と数える。目標は `ceil(今日の0時の時点で未回答の問題数 ÷ freshDays(daysLeft, finalDays))`（今日答えて減った分で目標が下がらない）。
- （PR 28。8.2 Q25）`freshDays(daysLeft, finalDays)` = `max(daysLeft − finalDays, ceil(daysLeft ÷ 2))`: 新しい問題を解く日数。試験の直前は復習に使うので除く。試験日が近いと除いた残りが 0 に近づいて目標が跳ね上がるので、残りの日数の半分より少なくしない（目標は `daysLeft` で割ったときの2倍まで。残り20日から効く）。そのため、目標どおりに解いても、仕上げの期間に新しい問題が1日あたり数問ほど残る。
  - 例: 900問・残り45日 → 900 ÷ 35 = 26問。残り10日で150問 → 150 ÷ 5 = 30問。前日は残りすべて。
  - `TodayGoal` は `{ kind: 'goal', daysLeft, remainingAtStartOfDay, target, done }`（未回答が無ければ `target` は 0）・`{ kind: 'exam-day' }`（`daysLeft` が 0）・`{ kind: 'passed', daysAgo }`（負）。当日と過ぎた後は目標を出さない（「今日は試験日です」「試験日が過ぎました。設定で試験日を設定し直してください」。5.3 S1）。
- `isTodayGoalMet(goal)`: 目標が1問以上で、済が目標に届いた（ホームで「達成」を出す）。
- 「残り問題数」は未回答の問題数とする（8.2 Q11）。
- （PR 18）`todayMenu(goal, dueCount): TodayMenu | null`（`{ review, fresh }`）: ホームの「今日のメニュー」の問題数。`review` は復習の日が来た問題すべて、`fresh` は今日の目標の残り（`max(target − done, 0)`）。試験日が無い・当日・過ぎた後（`goal` が `'goal'` でない）と、どちらも0問のときは null（カードを出さない）。

#### （PR 26）`LapForecast`（1周の見通し）
- `lapForecast(today, questionIds, records, examDate, windowDays): LapForecast | null`。対象はいま取り込んである問題（重なりは1問）。問題が無ければ null。保存せず回答から毎回導く（2.1）。
- 「答えた問題」は `records.of(id).firstAnsweredAt()` があるもの（`StudyPlan` と同じ「1回以上答えた」。正誤は問わない）。すべて答えていれば `{ kind: 'done', total }`。
- ペース `pacePerDay` は、直近 `windowDays` 日（`LAP_PACE_WINDOW_DAYS` = 7。`src/config/studyPlan.ts`）に初めて答えた問題の数 ÷ `windowDays`。今日は入れない（1日の中で見込みが揺れないように）。答えなかった日も数える（8.2 Q23）。
- 終わる日 `finishOn` は、今日から `ceil(残り ÷ ペース)` 日目（今日を1日目と数える）。ペースが 0 なら null。
- 試験日があり、まだ前日以前（`daysLeft` が1以上。`StudyPlan` と同じ数え方）なら `exam` に `{ examDate, daysLeft, requiredPerDay, onTrack, extraPerDay }`。`requiredPerDay` = `ceil(残り ÷ daysLeft)`、`onTrack` は終わる日が試験日の前日までに来るか、`extraPerDay` は間に合わないときの足りない1日あたりの問題数（`max(1, ceil(requiredPerDay − ペース))`。間に合えば 0）。当日・過ぎた後は null。
- 割るのは `daysLeft` のまま（PR 28 の仕上げの期間は除かない）。ここで出すのは「試験日までに1周するのに最低限要る数」で、今日の目標（復習の日を残した配分）より少なくなる。

#### （PR 30）`FirstAttemptStats`（実力の目安）
- `firstAttemptStats(questions, records, maxWeeks): FirstAttemptStats`（`{ total, subjects, weeks }`。数はどれも `{ answeredCount, firstCorrectCount }`）。正答率は `firstAttemptAccuracy(counts)`（答えていなければ null）。保存せず回答から毎回導く（2.1）。
- 問題ごとに初めての回答（`LearningRecord.first`）だけを数える。`latestAccuracy`（8.2 Q12）は解き直すほど上がるので、覚えた答えか力がついたのかを見分けるために別に出す。
- 対象はいま取り込んである問題。演習も模試も入れる。「自信なし」の印を付けた正解は、ほかの正答率と同じく正解に数える。
- `subjects` は答えた問題がある科目だけ。`weeks` は初めて答えた日の週（日曜始まり・端末ローカル。`StudyCalendar` と同じ）ごとで、初めて答えた問題がある週だけを古い順に、新しいほうから `maxWeeks` 週（`FIRST_ATTEMPT_WEEKS` = 8。`src/config/diagnosisRules.ts`）。

#### （PR 19）`StudyCalendar`（学習カレンダー）
- `studyCalendar(answers, today, weeks): StudyCalendar`。回答の日時（端末ローカルの日付）から毎回導く（保存しない。2.1）。演習・模試の回答を区別せず、取り込みを消した科目の回答も数える（学習した日なので）。
- `weeks`: 今日の週を含む `weeks` 週（`CALENDAR_WEEKS` = 13。`src/config/calendar.ts`）を日曜始まりで、古い週から。1日は `{ date, count, future }`（今日より後は `future` で数えない）。
- `currentStreak`: いま続いている日数。今日答えていれば今日まで、まだなら昨日まで数える（今日の分を解くまでは途切れない）。昨日も今日も答えていなければ 0。
- `longestStreak`: これまででいちばん長く続いた日数（カレンダーの外の日も含む。今日より後の回答は数えない）。`todayCount`・`activeDays`（期間に答えた日の数）・`answersInRange`（期間の回答数）。

#### （PR 18）`BackupReminder`（バックアップの知らせ）
- `backupReminder({ lastBackupAt, firstAnsweredAt, latestAnsweredAt, today, afterDays }): BackupReminder | null`。`{ kind: 'never' | 'stale', days }`。
- 回答が無い・最後に書き出した後に答えていない（書き出したものに全部入っている）なら null。書き出した日（一度も無ければ最初に答えた日。端末ローカルの日付）から `afterDays`（`BACKUP_REMINDER_AFTER_DAYS` = 7。`src/config/backup.ts`）日たったら知らせる。
- 端末の保存領域が消えると学習記録が戻らないため（3.6・5.5）。書き出した日時は設定の `lastBackupAt`（端末ごと。バックアップには入れない。3.5・3.7）。

#### （第3段階）`ReviewPolicy`（間隔をあけた復習。PR 15）
```ts
export interface ReviewPolicy {
  /** 次に復習する日。対象外（一度も間違えていない）・卒業済みなら null */
  dueOn(record: LearningRecord): LocalDate | null;
}
export function isDueForReview(policy: ReviewPolicy, record: LearningRecord, today: LocalDate): boolean;  // 予定日が今日以前
export interface ReviewContext { policy: ReviewPolicy; today: LocalDate }   // 出題で「復習の日が来た問題」を選ぶとき
export function dueForReview(questions, records, context: ReviewContext): ReviewEntry[];  // { question, record, dueOn }
```
- 既定の実装 `IntervalReviewPolicy(intervals, confirmAfterDays)`（composition で `REVIEW_INTERVALS_DAYS` = `[1, 3, 7, 14, 30]` と `CONFIRM_AFTER_DAYS` = 21 を渡す。`confirmAfterDays` を省くと下の確認をしない。空・1未満・整数でない間隔は `ValidationError`）: 回答を時刻順にたどり、間違えたら（「自信なし」の印を付けた正解も。`record.isConfidentlyCorrect` で判断。PR 20）段階 0（その日から `intervals[0]` 日後。既定は翌日）、予定日以降に正解したら次の段階（正解した日から `intervals[段階]` 日後）、予定日より前の正解は段階を変えない（ほかの演習でたまたま解いた分で先に進めない）。最後の段階を過ぎたら復習を終える（null）。また間違えたら段階 0 に戻る。
  - 例: 12/10 に間違える → 12/11。12/13 に正解（2日遅れ）→ 12/16。12/16 に正解 → 12/23 … 30日後の予定日以降に正解すると外れる。
  - 日付は回答の時刻の端末ローカルの日付で数える（`LocalDate.fromDate`）。予定は保存せず、回答の並びから毎回導く（2.1）。
- この間隔で復習するのは「一度でも間違えた問題」（8.2 Q8）。間隔は `src/config/reviewIntervals.ts`。
- （PR 28。8.2 Q25）一度も間違えていない問題は、初めて正解した日から `confirmAfterDays` 日後に**1回だけ確認**する（忘れた問題と、当てずっぽうで正解した問題を拾う）。その日より前の正解では予定は変わらない。その日以降に（自信ありで）正解したら終わり、間違えたら段階 0 から上の間隔に入る。
  - 例: 12/1 に正解 → 12/22。12/22 以降に正解すると、もう出ない。12/22 に間違えると 12/23。
- 間違いノート（2回続けて正解で外れる。8.2 Q7）とは別に決める。予定日に正解しても間違いノートには残ることがあり、間違いノートから外れても復習の日は来る。
- `dueForReview` はいまある問題だけを、渡した問題の順（科目 → 番号）で返す（ホームの「今日の復習」・S8 の復習の日のタブ）。
- 方式を変えるときはこのインターフェースの実装を差し替える（記録の形は変わらない）。
- （PR 18・PR 28）試験日に合わせる: `ExamDateReviewPolicy(base, examDate, finalDays)` は、間違えたことのある問題の予定日が試験日以降になるなら、**仕上げの期間**（試験日の前日までの `finalDays` 日間。`FINAL_REVIEW_DAYS` = 10）のどこかに早める（試験の前にもう一度解けるように）。
  - 日は `仕上げの期間の初日 + QuestionId.spreadIndex(id, finalDays)`。問題 ID だけで決まるので、予定を保存しなくても何度計算しても同じ日になり、続いた番号の問題は別の日に分かれる。PR 18 では前日にすべて詰めていたが、900問を毎日解く試算（初回の正答率 60%・復習 80%・試験まで30〜60日）で前日に約340問が集まったため、分けるようにした（同じ試算で1日の最大は約100〜115問）。
  - 仕上げの期間に入ってから答えた問題は早めない（もう一度解けているので）。一度も間違えていない問題の確認も早めない（最後に解いてから3週間たっていないので）。
  - 例: 試験日 1/20（仕上げの期間 1/10〜1/19）。1/7 に正解して次が 1/21 になる `GK02-0003` → 1/17。1/17 に解いたら、もう早めない。1/19 に間違えた問題は翌日（試験日）のまま。
  - 試験日を入れたのが仕上げの期間の途中なら、過ぎた日の分はその日にまとめて来る。
  - `reviewContextFor(policy, today, examDate, finalDays): ReviewContext` で作る。試験日があり、今日が試験日より前のときだけ早める（試験日が無い・当日・過ぎた後はもとの方式のまま。過ぎた試験日で予定が前に寄らないように）。
  - 演習（`QuizService`。設定の試験日）・ホームの「今日の復習」と S8（`LearningService.dueForReview(today, examDate)`。画面が設定の試験日を渡す）で同じものを使う。予定は保存しないので、試験日を変えるとすぐに変わる。

#### （第3段階）`LearningStats`（学習診断。PR 14）
- `learningStats(questions, records): LearningStats` … 全体・科目・分野（科目, 大分類）・難易度ごとに「問題数・回答済み・最新の回答が正解・初めての回答が正解（`firstCorrectCount`。PR 33）・すべての回答・そのうち正解・間違いノートに残っている数・所要時間の合計（`totalElapsedMs`）・時間がかかった問題の数（`slowCount`）・同じ誤りを繰り返した問題の数（`repeatedMistakeCount`）」（`StatsCounts`。所要時間と時間がかかった問題は PR 21、同じ誤りは PR 22）を集計する。平均の所要時間は `averageElapsedMs(counts)`（すべての回答の1回あたり。演習も模試も入れる。答えていなければ null）。正答率は最新の回答（`latestAccuracy`）、すべての回答の正答率（`allAttemptsAccuracy`）は参考（8.2 Q12）。
  - 形は `{ total, subjects: [{ subject, categories: [{ category: { subject, major }, …数 }], …数 }], difficulties: [{ difficulty, …数 }] }`。科目・難易度は問題があるものだけを決まった順に。分野は科目の中で、大分類が問題の番号の順に初めて出てきた順（大分類の名前は取り込んだ問題のもの。アプリのコードには持たない）。
  - 数えるのはいまある問題の記録だけ（取り込みを消した科目の回答は入らない）。同じ名前の大分類でも科目が違えば別の分野（追加した問題も、分類の名前が違えば別の分野。4.8）。
- `recommend(stats, rules): Recommendation[]`（`{ category, reason, criteria }`。上位 `maxRecommendations` 個、同じ分野は1回だけ）: 分野ごとに、次の順で選ぶ。
  1. 回答済みが `minAnsweredForAccuracy`（5）問以上で、正答率が `weakAccuracyBelow`（0.7）より低い分野。正答率の低い順（同じなら回答済みの多い順）。理由は「正答率 48%（回答済み 25問）」。条件はその分野の全問をシャッフルで。
  2. （PR 33）回答済みが `minAnsweredForAccuracy` 問以上で、**初めての回答の正答率**が `weakFirstAccuracyBelow`（0.5）より低い分野。低い順（同じなら回答済みの多い順）。解き直した問題だけ解けていて、初めて見る問題は落としやすい分野を見つけるため。理由は「初回の正答率 40%（今は 80%）未回答 12問」。条件はその分野の未回答（無ければ間違いノート）を順番どおり。
     - 初めての回答の正答率は解き直しても変わらないので、ずっと提案に残らないよう、未回答か間違いノートの問題がある分野だけにする。どちらも無くなれば、忘れないための解き直しは間隔をあけた復習に任せる。
     - しきい値を7割にしないのは、初めて見る問題の正答率は低めに出て、ほとんどの分野が入ってしまうため。
  3. まだ解いていない問題がある分野。未回答の多い順。理由は「未回答 22問」。条件はその分野の未回答を順番どおり（続きの未回答から出る）。
  4. 間違いノートに残っている問題がある分野。多い順。理由は「間違いノート 4問」。条件はその分野の間違いノートを順番どおり。
  - どれも同じなら分野の並び（科目 → 大分類が出てきた順）。問題数はどれも `quizLimit`（10問）。
  - 正答率のしきい値（7割）は、正答率が十分な分野より、まだ解いていない分野を先に出すため（「正答率が低い順」だけにすると、9割の分野が未回答の分野より先に出る）。
  - しきい値は `src/config/diagnosisRules.ts`（`DiagnosisRules`。ドメインは引数で受け取る）。

### 2.5 出題（`domain/quiz/`）

#### `QuizCriteria`（出題条件）

| 項目 | 型 | 説明 |
|---|---|---|
| `subjects` | `readonly SubjectCode[]` | 空ならすべての科目（取り込んだもの） |
| `difficulties` | `readonly Difficulty[]` | 空ならすべて |
| `status` | `'all' \| 'unanswered' \| 'mistakes' \| 'bookmarked' \| 'due' \| 'today' \| 'short' \| 'slow' \| 'repeated'` | 対象。時間がかかった問題（`'slow'`。PR 21）は `isSlowCorrect`、同じ誤りを繰り返した問題（`'repeated'`。PR 22）は `hasRepeatedMistake`（2.4）。間違いノートは `isInMistakeNotebook`、ブックマークは `isBookmarked` で選ぶ（PR 10）。復習の日が来た問題（`'due'`。第3段階。PR 15）は `isDueForReview`（2.4）。今日のメニュー（`'today'`。PR 18）は復習の日が来た問題と未回答（ホームのカードから始めるときだけ。S2 では選べず、前回の条件にも入らない。「続きから」のカードでは「今日のメニュー」とだけ書く） |
| `categories` | `readonly QuizCategory[]`（`{ subject, major, minor? }`。第3段階。PR 14。`minor` は PR 25） | 分野（科目と大分類。小分類があればその小分類だけ）。空ならすべて。学習診断の提案と問題の詳細の［同じ小分類の n問を解く］（PR 25）から始めるときだけ使う（S2 では選べず、前回の条件にも持ち込まない）。問題が分野に入るかは `categoryIncludes`（小分類の無い分野は大分類のすべて）、同じ分野かは `isSameCategory`（小分類も比べる）。小分類があるときは「続きから」で「基礎・歴史・小分類の名前」。`quizCriteria` では省けて（空）、重複を除いて科目の順に並べる。「続きから」のカードでは「DL基礎・大分類の名前・未回答」（2つ以上なら「2分野」） |
| `source` | `'all' \| 'textbook' \| 'added'` | 出どころ（PR 17。4.8）。すべて／教材の PDF の問題だけ／追加した問題だけ。`quizCriteria` では省けて（`'all'`）、保存済みの条件に無ければ `'all'` と読む。「続きから」のカードでは「教材だけ」「追加だけ」（すべては書かない） |
| `order` | `'sequential' \| 'shuffled' \| 'mixed'` | 順番どおり（科目 → 番号。追加した問題は教材の問題の後に記号 → 番号）／シャッフル／科目を混ぜる（`'mixed'`。PR 29。ホームの「今日のメニュー」と「すぐに解く」だけ。S2 では選べず、前回の条件にも入らない。見出しにも書かない） |
| `limit` | `number \| null` | 問題数（null はすべて） |

- `quickStartCriteria({ unanswered, due }, recommended, limit)`: ホームの「すぐに解く」の条件（5.3 S1）。上から順に、合うものを `limit` 問。`limit` は `QUICK_START_LIMIT`（`src/config/quiz.ts`。10問）。
  1. 未回答があれば、全科目の未回答から科目を混ぜて（科目ごとに続きの未回答から出る。PR 29）。
  2. 未回答が無く、復習の日が来た問題があれば、それを科目を混ぜて（PR 18・PR 29）。
  3. どちらも無く、学習診断の提案（`recommend` の先頭。苦手な分野・間違いノート）があれば、その条件（PR 18。2周目以降も弱いところから出す）。
  4. どれも無ければ、全科目からシャッフル。
- （PR 21）`slowQuestionsCriteria()`: 学習診断の［n問を解く］の条件（全科目・`status: 'slow'`・順番どおり・すべて）。
- （PR 22）`repeatedMistakesCriteria()`: 学習診断の同じ誤りの［n問を解く］の条件（全科目・`status: 'repeated'`・順番どおり・すべて）。
- （PR 25）`minorCategoryCriteria(question)`: 問題の詳細の［同じ小分類の n問を解く］の条件（全科目・すべて・順番どおり・すべての数・分野はその問題の科目・大分類・小分類）。その問題も含む（8.2 Q22）。
- （PR 24）`searchCriteria(limit)`: 検索で当たった問題の演習の条件（全科目・`status: 'search'`・順番どおり・出した数）。`'search'` は演習の見出し（「検索した問題」）のためだけの値で、問題は `QuizService.startSearch` が検索で選んで渡す（条件だけでは選べないので、`QuestionSelector` では何にも当たらない）。探した語は条件に入れない（保存しない）。S2 では選べない。
- （PR 18）`todayMenuCriteria(menu)`: 今日のメニューの条件（全科目・`status: 'today'`・科目を混ぜて（PR 29）・`limit` は `review + fresh`）。
- （PR 31）`shortQuizCriteria(limit)`: 「5分だけ解く」の条件（全科目・`status: 'short'`・科目を混ぜて）。選び方と並びは今日のメニューと同じ（復習の日が来た問題を先に、続けて未回答）。`limit` は `SHORT_QUIZ_MAX_QUESTIONS`（30問。1問10秒で解いても5分もつ数を用意しておくだけで、終わりは時間で決まる）。S2 では選べず、前回の条件にも入らない。

#### `QuestionSelector`
```ts
/** 条件に合う問題を選び、出題の順に並べる。乱数は注入する（テストでは決まった乱数） */
export function selectQuestions(
  questions: readonly Question[], records: LearningRecords, criteria: QuizCriteria, random: Random, review: ReviewContext,
): QuestionId[];
export function countMatching(questions, records, criteria, review: ReviewContext): number;  // 「該当 n問」（limit は数えない）
```
- `review`（復習の方式と今日。2.4）は対象が `'due'` のときだけ使う。今日は `QuizService` が `Clock` の端末ローカルの日付で渡す（PR 15）。
- シャッフルのときは全体を並べ替えてから `limit` で切る。順番どおりのときは先頭から `limit`（未回答だけ＋順番どおりなら「続きの未回答」から順に出る）。
- 今日のメニュー（`'today'`。PR 18）は、復習の日が来た問題を先に、続けて未回答（それぞれの中で `order` のとおり）を並べてから `limit` で切る。
- 科目を混ぜる（`'mixed'`。PR 29。8.2 Q26）: 科目の中は番号の順（追加した問題はその科目の教材の問題の後）のまま、科目ごとに i 番目（0から）の問題を `(i + 0.5) ÷ その科目の数` の位置に置き、位置の順（同じなら科目の順）に並べて `limit` で切る。残りの数に比例して混ざるので、毎日続けるとどの科目もほぼ同時に終わる（150問と50問なら 3対1）。乱数は使わない。
  - 順番どおりだと GK01 だけが何日も続き、最後の科目に入るのが試験の直前になる。混ぜると、どの科目も早くから解き始め、復習の間隔も取れる。

#### `QuizSession`（出題順・現在位置・結果。再開に使う）

| プロパティ | 型 | 説明 |
|---|---|---|
| `id` | `string` | UUID |
| `criteria` | `QuizCriteria` | 始めたときの条件（「続きから」のカードに出す） |
| `retryOf` | `{ sessionId, which: 'wrong' \| 'skipped' } \| null` | 結果の画面からのやり直しなら、元の演習と種類（「続きから」のカードの見出しを「間違えた問題をもう一度」などにする） |
| `timeBox` | `{ limitMs, spentMs } \| null` | （PR 31）時間で区切る演習の区切りと使った時間。ふつうの演習・やり直しは null |
| `questionIds` | `readonly QuestionId[]` | 始めたときに決めた出題の順（時間で終わったら、出していない問題は除く。PR 31） |
| `choiceOrders` | `readonly ChoiceOrder[]` | 問題ごとの表示の順（始めたときに決める。再開しても同じ順） |
| `results` | `readonly (SessionResult \| null)[]` | 位置ごとの結果。`{ kind: 'answered', answerId, chosenKey, isCorrect }` か `{ kind: 'skipped' }` |
| `position` | `number` | いま出している位置 |
| `startedAt` / `updatedAt` | `Date` | |
| `finishedAt` | `Date \| null` | 終わった日時 |

| メソッド | 説明 |
|---|---|
| `static start({ id, criteria, retryOf?, timeLimitMs?, questionIds, choiceOrders, now })` | 0問なら `ValidationError` |
| `static restore(snapshot)` / `toSnapshot()` | 保存した形から（数・位置・ID・結果の形を確かめる。合わなければ `ValidationError`） |
| `currentId()` / `currentOrder()` / `currentResult()` | いまの問題・表示の順・結果（答え済みなら再開したときも解説の状態で出す） |
| `answer(answer: Answer, now)` | いまの位置に結果を入れる。答え済みの位置なら `DomainError`（変えるには `retract` で取り消す） |
| `retract(now)` | いまの位置の回答を取り消して、答える前に戻す（押し間違い。PR 32）。答えていない位置・終わった演習なら `DomainError` |
| `skip(now)` | 答えずに次へ（記録しない。5.3 S3・8.2 Q6） |
| `next(now)` | 答えた後に次の位置へ。最後か、時間で区切る演習の時間が来ていれば（PR 31）`finishedAt` を入れる。答えていなければ `DomainError`（答えずに進むのは `skip`） |
| `finish(now)` | 途中で終わりにする（新しい演習を始めたとき） |
| `isFinished()` / `isLast()` | `isLast` は最後の位置か（［次へ］が［結果を見る］になる） |
| `isTimeUp()` | 時間で区切る演習で、使った時間が区切りに届いたか（PR 31） |
| `isTodayMenuStartedOn(today)` | その日（端末ローカル）に始めた今日のメニューか（PR 18。ホームで今日のメニューのカードを出さず「続きから」で続ける。前の日のメニューが途中なら、カードを出して新しく始められる） |
| `progress()` | `{ total, answered, correct, skipped }` |
| `skippedIds()` / `wrongIds()` | 結果の画面の「とばした問題を解く」「間違えた問題をもう一度」に使う |

- （PR 31）時間で区切る演習（「5分だけ解く」）: 答える・とばす・次へのたびに、前の操作からの時間を `spentMs` に足す。始めた時刻からの差にしないのは、途中で閉じて後から続けられるようにするため。1回に足すのは `TIME_BOX_MAX_GAP_MS`（2分）までで、閉じていた時間で終わってしまわない。
  - 時間が来ても、いまの問題は答えて解説を読める。その後の［次へ］（か［とばす］）で終わり、まだ出していない問題は除く（結果の「n問中」は出した問題だけ）。時間より先に問題が無くなれば、ふつうに終わる。
- 演習の途中のセッションは1つだけ（`findActive`）。新しく始めたら、前の途中のセッションは終わったものにする。答えた分は回答として記録済みなので失われない。

#### `Random`（`domain/shared/Random.ts`）
```ts
export interface Random { next(): number }  // 0 以上 1 未満
export function shuffle<T>(items: readonly T[], random: Random): T[];  // Fisher–Yates。新しい配列を返す
```
本番は `MathRandom`（`Math.random`）、テストは決まった乱数（`SeededRandom`）。

### 2.6 （第3段階）模試（`domain/exam/`）

#### `MockExam`

| プロパティ | 型 | 説明 |
|---|---|---|
| `id` | `string` | |
| `preset` | `{ questionCount: number; timeLimitMs: number }` | 145問100分・58問40分・29問20分（1問あたり約41秒でそろえる。選べるものは `src/config/mockExam.ts`） |
| `questionIds` / `choiceOrders` | | 始めたときに決める（選択肢の表示の順は演習と同じく設定のシャッフルで決める） |
| `selections` | `readonly (ChoiceKey \| null)[]` | 選んだ肢（教材の記号。終了までは選び直せる。採点しない） |
| `flagged` | `readonly boolean[]` | 「見直す」の印 |
| `timeSpentMs` | `readonly number[]` | 問題ごとに表示していた時間の合計（画面で測った分。裏に回っていた時間は除く） |
| `position` | `number` | いまの問題 |
| `startedAt` / `updatedAt` | `Date` | |
| `finishedAt` | `Date \| null` | |
| `outcomes` | `readonly ('correct' \| 'wrong' \| 'unanswered')[] \| null` | 採点の結果。終わったときに決めて持つ（後で教材を取り込み直しても、そのときの得点が変わらない）。途中は null |

| メソッド | 説明 |
|---|---|
| `static start({ id, preset, questionIds, choiceOrders, now })` / `static restore(snapshot)` | 0問・同じ問題が2回・数の合わない欄などは ValidationError |
| `deadline()` / `remainingMs(now)` / `isTimeUp(now)` | 時計は止めない（閉じても進む。本番と同じ。8.2 Q9） |
| `select(key, now)` / `toggleFlag(now)` | いまの問題に。終わった・締め切りを過ぎた模試は DomainError。選んだ肢を外す操作は持たない（未回答も不正解として数えるので、外す意味が無い） |
| `moveTo(index, elapsedMs, now)` | ほかの問題へ。離れる問題の表示時間（画面で測った分）を足す |
| `finish(now, elapsedMs, questions)` | `finishedAt = min(now, deadline)`（開き直したときに時間切れなら、締め切りの時刻）。いまの問題の表示時間を足し、採点して `outcomes` を決める。`questions` に無い問題（取り込みを消した科目）は未回答と同じ。終わっていればそのまま |
| `result(): MockExamResult` | 正解・不正解・未回答の数、科目ごとの得点（出した科目だけ・科目の順）、使った時間（`finishedAt - startedAt`）。未回答は不正解として数える |
| `toAnswers(questions): Answer[]` | 選んだ問題だけを `mode: 'mock'`・`sessionId` = 模試の ID の回答にする（答えた日時は終わった時刻、所要時間は表示していた時間。10分で頭打ち）。回答の ID は `<模試の ID>:<番号>`（`mockAnswerId`）で、終了の保存をやり直しても2重にならない |

#### `selectForMockExam(questions, preset, random, rule)`
- `rule`（`MockExamRule`。資格ごと。`src/config/certifications.ts`。PR 35）は、出せる問題（教材の PDF だけ・すべて）と科目の比（均等なら null）。下は G検定（省いたとき）の決まりで、情報セキュリティマネジメント試験は比で選ぶ（4.10）。
- 6科目から均等に選ぶ。割り切れない分（145問なら1問）は乱数で選んだ科目に1問ずつ足す（145 → 25・24・24・24・24・24、58 → 10・10・10・10・9・9、29 → 5・5・5・5・5・4）。
- 模試は教材の PDF の問題（`source: 'textbook'`）からだけ選ぶ（追加した問題は Claude が作ったもので、本番の形に近いとは限らないため。4.8）。
- 科目の中はランダムに選ぶ。難易度の割合はそろえず、未回答の問題も優先しない（8.2 Q10。使ってみて足りなければ直す）。取り込んでいない科目があるときは、取り込んだ科目だけで均等にし、画面で知らせる。
- 科目の問題が足りなければほかの科目から足し、全部で足りなければある分だけ出す（時間は選んだ長さのまま。画面で知らせる）。
- 並びは科目の順（本番に近く、科目ごとの得点と見比べやすい）。科目の中は選んだ順（ランダム）。
- `mockExamPool(questions)` は科目ごとの出せる問題の数（準備の画面の知らせに使う）。

#### `mockExamTrend(exams, { pointLimit, recentCount }): MockExamTrend`（PR 23）
- 終わった模試（途中の模試は除く）から得点の推移を作る。長さの違う模試も分けずに、正答率でまとめて並べる（8.2 Q20）。
- `points`: 終わった順（古い順）の1回ずつの得点（`examId`・`finishedAt`・`preset`・`total`・`correct`）。新しいほうから `pointLimit`（`MOCK_EXAM_TREND_POINTS`＝10）回まで。未回答は不正解として数える（`result()` と同じ）。
- `bySubject`: 直近 `recentCount`（`MOCK_EXAM_TREND_RECENT`＝5）回を合わせた科目ごとの得点（出した科目だけ）。正答率の低い順、同じなら科目の順（割り算せず掛け算で比べる）。`recentCount` は実際にまとめた回数（終わった模試が少なければその数）。
- `weakest`: 正答率が一番低い科目。2科目以上あり、一番高い科目より低いときだけ（全部同じなら null）。
- 前回との差は、画面に出す丸めた % どうしの差にする（表示と食い違わないよう `ui/format/mockExam.ts` の `trendSummary` で出す）。

### 2.7 共通（`domain/shared/`）
- `Clock`・`IdGenerator`・`LocalDate` は mochimono-check と同じ（6章）。
- `DomainError`（業務ルール違反）と `ValidationError`（`field` 付き）。

### 2.8 アプリケーション層

UI はサービスを呼ぶ。サービスは「取得 → ドメインの操作 → 保存」の段取りだけを書き、業務ルールは書かない。変更操作は composition root で作った1つの `SerialExecutor` で受け付けた順に実行する（mochimono-check と同じ。取り込み・回答・復元が割り込んで上書きしないように）。

#### `TextbookImportService`
```ts
export class TextbookImportService {
  constructor(reader: PdfReader, questions: QuestionRepository, clock: Clock, serial: SerialExecutor) {}
  /** 1冊を読んで解析・検証する（保存はしない）。開けなければ FileReadError */
  read(file: { name: string; data: ArrayBuffer }, onProgress?: (page: number, pages: number) => void,
       signal?: AbortSignal): Promise<ImportDraft>;
  /** 科目を選び直す（見つからなかった・違っていたとき） */
  withSubject(draft: ImportDraft, subject: SubjectCode): ImportDraft;
  /** （PR 17）追加問題ファイルを読んで検証する（保存はしない。取り込み済みのファイルとの記号の重なりも見る。4.8） */
  readPack(file: { name: string; text: string }): Promise<PackDraft>;
  /** 合格した問題を冊ごと・追加問題ファイルごとに保存する（冊が先。学習記録には触らない） */
  save(drafts: readonly ImportDraft[], packs?: readonly PackDraft[]): Promise<{ textbooks: number; packs: number; questions: number }>;
  listTextbooks(): Promise<Textbook[]>;
  deleteTextbook(subject: SubjectCode): Promise<void>;   // 学習記録・追加した問題は消さない
  listPacks(): Promise<ImportedPack[]>;                   // （PR 17）
  deletePack(packId: string): Promise<void>;             // （PR 17）学習記録は消さない
}
// ImportDraft = { fileName, parsed: ParsedTextbook, report: TextbookReport | null（科目が決まるまで null） }
// PackDraft = { fileName, report: QuestionPackReport }
```
- `save` は、科目が決まっていない冊・保存できる問題が無い冊（`report.canSave()` が false）・同じ科目の冊が2つ（`duplicateSubjects`）があれば、何も保存せずに `ValidationError`（画面はその前に止める。4.5）。
- `save` は追加問題ファイルについても、保存できないファイル・同じ記号か同じ `packId` のファイルが2つ・取り込み済みのほかのファイルとの記号の重なり（保存の直前に読み直して確かめる）があれば、何も保存せずに `ValidationError`（4.8）。
- 冊の情報は `textbookFromReport`（`domain/textbook/importPlan.ts`）で作る。`problemCount` は「150問のうち今回保存しなかった問題の数」（不合格・欠番・重複）、`importedAt` は保存した時刻（`Clock`）。

#### `QuizService`
```ts
export class QuizService {
  constructor(questions: QuestionRepository, records: LearningRecordRepository, sessions: QuizSessionRepository,
              settings: SettingsStore, clock: Clock, ids: IdGenerator, random: Random, serial: SerialExecutor,
              review: ReviewPolicy) {}   // review は第3段階（PR 15）
  countMatching(criteria: QuizCriteria): Promise<number>;
  start(criteria: QuizCriteria): Promise<QuizSession>;      // 選ぶ・表示の順を決める（設定のシャッフル）・保存
  activeSession(): Promise<QuizSession | null>;
  session(id: string): Promise<QuizSession | null>;       // 終わったものも（結果の画面）
  questionOf(id: QuestionId): Promise<Question | null>;
  questionsOf(ids: readonly QuestionId[]): Promise<Map<QuestionId, Question>>;  // 結果の画面の一覧（見つかったものだけ）
  answer(sessionId: string, chosenKey: ChoiceKey, elapsedMs: number, unsure?: boolean): Promise<QuizSession>;  // unsure は PR 20
  skip(sessionId: string): Promise<QuizSession>;
  next(sessionId: string): Promise<QuizSession>;
  retry(sessionId: string, which: 'wrong' | 'skipped'): Promise<QuizSession>;  // 結果の画面から
  search(query: string): Promise<SearchHit[]>;          // 問題の検索（S14。PR 24）
  startSearch(query: string): Promise<QuizSession>;     // 当たった問題を先頭から SEARCH_QUIZ_LIMIT（30）問まで。条件は searchCriteria（PR 24）
  subscribe(listener: () => void): () => void;
}
```
- `answer` は回答（`Answer`）を先に保存し、次にセッションを保存する。間でアプリが閉じても回答は失われない（再開すると同じ問題がまだ答えていない状態で出るだけ）。`unsure` なら回答の次に「自信なし」の印（`AnswerMark`）も保存する（PR 20）。
- （PR 32）`retract(sessionId)` は、いまの問題の回答に取り消しの印を付け、セッションを答える前に戻す。印を先に保存し、次にセッションを保存する（間で閉じても答えた状態のままなので、もう一度取り消せる）。
- 問題が見つからない ID（取り込みを消した科目など）は、セッションを進めるとき（`next`・`skip`）に「とばした」にして飛ばす。再開したときに今の問題が無ければ、演習の画面が「問題が見つかりません」と［とばす］を出す（PR 8）。
- `start` は途中の演習を終わったものにしてから新しいセッションを保存し、終わった演習を新しい順に `FINISHED_SESSIONS_KEEP`（`src/config/quiz.ts`。30件）だけ残す（`prune`）。
- 対象が「復習の日が来た問題」のとき、`countMatching`・`start` は `clock.now()` の端末ローカルの日付を今日として選ぶ（PR 15）。
- `retry` は元の演習の `wrongIds()`・`skippedIds()` のうち、今ある問題だけを元の順のまま出す新しい演習を始める（`start` と同じく途中の演習を終わりにし、残す数で切る）。条件は元の演習の `criteria` を引き継ぎ、`retryOf` に元の演習と種類を入れる。選択肢の表示の順は設定（シャッフル）で決め直す。問題が1問も無ければ `ValidationError`。

#### `LearningService`
- `new LearningService(questions, records, clock, serial, review)`（`review: ReviewPolicy` は第3段階。PR 15）。
- `overview(): Promise<LearningOverview>`（ホームの科目の一覧）、`recordOf(id)`（問題の詳細の履歴とブックマーク。☆ も使う）。
- `notebook(): Promise<Notebook>`（間違いノートとブックマークの一覧。S8・ホームの「今日の復習」）。
- `setBookmark(id, bookmarked)`（☆ を付ける・外す。`Bookmark.create(id, bookmarked, clock.now())` を `serial` の中で保存する）。
- （PR 20）`setUnsure(answerId, questionId, unsure)`（答えた後に「自信なし」の印を付ける・外す。`AnswerMark.create` を `serial` の中で保存する）。記録（`recordOf`・`notebook`・`stats`・`dueForReview`）は回答・ブックマーク・印から作る。
- `subscribe` は回答・ブックマーク・問題の変更を知らせる（別のタブでの変更も）。
- （第2段階）`todayGoal(examDate, today): Promise<TodayGoal>`（ホームの試験までの日数と今日の目標。いま取り込んである問題と回答から `StudyPlan` で導く。試験日は設定から、今日は画面の `useNow`（0時で切り替わる）から受け取る）。
- （PR 26）`lapForecast(today, examDate): Promise<LapForecast | null>`（1周の見通し。いま取り込んである問題と回答から `lapForecast` で導く。ペースの日数は `LAP_PACE_WINDOW_DAYS`。ホームのカードの1行と S12）。
- （PR 30）`firstAttempts(): Promise<FirstAttemptStats>`（実力の目安。S12）。
- （PR 17）`recordedPackCodes(): Promise<string[]>`（回答・ブックマークに残っている追加した問題の記号。設定の画面の「次に作るファイルの記号」で、消したファイルの記号を避ける。4.8）。
- （第3段階）`stats(): Promise<LearningStats>`・`recommendations(): Promise<Recommendation[]>`（学習診断。PR 14。しきい値は `DIAGNOSIS_RULES`）・`calendar(today): Promise<StudyCalendar>`（学習カレンダー。ホームのカード・S13。PR 19）・`dueForReview(today, examDate): Promise<ReviewEntry[]>`（復習の日が来た問題。ホームの「今日の復習」・S8 の復習の日のタブ。PR 15。今日は画面の `useNow` から、試験日は設定から受け取り、`reviewContextFor` で試験日に合わせる。PR 18）。

#### `SkippedRecordsService`
- `takeReport(): Promise<SkippedRecordsReport | null>` … 3つのリポジトリの「読み込めなかった（壊れた）レコード」の報告をまとめて返す（`{ questions: SkippedQuestionsReport | null, records: number }`。回答・ブックマーク・演習は数の合計）。報告はリポジトリが読み込んだときに溜まるので、ホームは読み込みが終わってから1回呼ぶ（3.3）。

#### `SettingsStore`（`application/settings/`。インターフェース。実装は `LocalSettingsStore`）
```ts
export interface Settings {
  shuffleChoices: boolean;               // 既定 true（8.2 Q4）
  fontSize: 'standard' | 'large' | 'xlarge';  // 既定 standard
  examDate: LocalDate | null;            // 第2段階（PR 12）。既定 null（未設定）
  lastCriteria: QuizCriteria | null;     // 出題条件（S2）で前回選んだもの
  lastBackupAt: Date | null;             // PR 18。最後にバックアップを書き出した日時（ホームの知らせ。バックアップには入れない）
}
export interface SettingsStore { get(): Settings; update(changes: Partial<Settings>): void; subscribe(l: () => void): () => void }
```
- `get()` は変わるまで同じオブジェクトを返す（UI は `useSyncExternalStore` でそのまま使える）。別のタブでの変更は `storage` イベントで知らせる。

#### `BackupService` / `BackupSerializer`（第2段階。PR 11）
mochimono-check の `BackupService` と同じ形（書き出しと、検証してからの全置き換え。1件でも不正なら何も変えない）。対象は学習記録（回答・ブックマーク・「自信なし」の印）と設定だけ（3.7）。
- `new BackupService(records, settings, clock, serializer, serial)`。`serial` はほかのサービスと共有する（実行中の回答・ブックマークの保存が、置き換えた後に書かれないように）。
- `exportAll(): Promise<{ fileName, json, summary }>` … 回答・ブックマーク・印・設定（シャッフル・文字の大きさ・試験日）を JSON にする。ファイル名は `backupFileName(now)`（端末のローカルの日時）。
- `inspect(json): BackupSummary` … 読み込む前の確認（書き出した日時・回答の数・付いているブックマークの数）。何も変えない。
- `importReplacingAll(json): Promise<BackupSummary>` … 検証してから `LearningRecordRepository.replaceAll` で回答・ブックマーク・印を置き換え、設定（シャッフル・文字の大きさ・試験日）を戻す。`lastBackupAt` は変えない（端末ごとのもの）。
- （PR 18）`recordExported(exportedAt)` … 書き出したファイルを渡せた（共有シート・ダウンロード）ときに、画面が呼んで設定の `lastBackupAt` に残す（共有シートを閉じたときは呼ばない）。`reminder(today): Promise<BackupReminder | null>` … ホームの知らせ（2.4。回答のいちばん古い・新しい日時と `lastBackupAt` から）。
- 読めなければ `BackupImportError`（`UserFacingError`。`problem` は `'corrupt' | 'newer' | 'other-app' | 'other-certification'`）。画面にはそのまま出す決まった文（3.7）。
- JSON の形式・移行・検証は `BackupSerializer`（インターフェース。実装は infrastructure の `JsonBackupSerializer`）の裏に置く（application から infrastructure を import しないため。mochimono-check の `ChecklistSerializer` と同じ）。

#### （第3段階）`MockExamService`
```ts
export class MockExamService {
  constructor(questions: QuestionRepository, records: LearningRecordRepository, exams: MockExamRepository,
    settings: SettingsStore, clock: Clock, ids: IdGenerator, random: Random, serial: SerialExecutor) {}
}
```
- `pool()` … 科目ごとの出せる問題の数。
- `start(preset)` … 選んで始める（出せる問題が無ければ ValidationError）。途中の模試があれば、先に終わらせて採点する。
- `active()` … ホーム・準備の画面の「続きから」。締め切りを過ぎていれば締め切りで終わらせて null。
- `current()` … 模試の画面が読む途中の模試（読むだけ。締め切りを過ぎていれば画面が `finish` を呼んで結果へ移る。読み込みの中で保存すると、その通知での読み直しと行き違うため）。
- `select(id, key)`・`toggleFlag(id)`・`moveTo(id, index, elapsedMs)` … 締め切りを過ぎていれば操作せずに終わらせた模試を返す（画面は結果へ）。
- `finish(id, elapsedMs)` … 採点して、回答を先に学習記録へ入れ（`addAnswers`。1つのトランザクション・通知は1回）、次に模試を保存する。間で閉じても、次に終わらせるときに同じ ID の回答で入れ直す。終わっていればそのまま。
- `exam(id)`・`history()`（終わった模試の新しい順）・`trend()`（得点の推移。`mockExamTrend` に設定の回数を渡す。PR 23）・`questionsOf(ids)`・`subscribe`（模試と問題の変更）。

---

## 3. リポジトリのインターフェースと IndexedDB の保存形式

### 3.1 インターフェース（ドメイン層に置く）

方針は mochimono-check と同じ: **最初から非同期（Promise）**、**変更は `subscribe` で知らせる**（UI は保存の後に自分で取り直さず、通知で取り直す）、**新しい形式のデータは型で知らせる**（`NewerDataVersionError`）。

`src/domain/question/QuestionRepository.ts`
```ts
export interface QuestionRepository {
  /** 取り込んだすべての問題（科目 → 番号の順）。900問・約1.9MB なので一度読んだらメモリに持つ */
  findAll(): Promise<Question[]>;
  findById(id: QuestionId): Promise<Question | null>;
  findByIds(ids: readonly QuestionId[]): Promise<Map<QuestionId, Question>>;
  listTextbooks(): Promise<Textbook[]>;
  /** 1冊分を1つのトランザクションで保存する。同じ ID の問題は置き換え、ほかの問題は残す */
  saveTextbook(textbook: Textbook, questions: readonly Question[]): Promise<void>;
  /** その科目の教材の問題と冊の情報を消す（追加した問題は消さない。学習記録は別のストアなので残る） */
  deleteTextbook(subject: SubjectCode): Promise<void>;
  /** （PR 17）取り込んだ追加問題ファイルの情報（記号の数字の順。4.8） */
  listPacks(): Promise<ImportedPack[]>;
  /**
   * （PR 17）追加問題ファイル1つ分を1つのトランザクションで保存する。その記号の問題はすべて置き換える（今回保存しない問題は消す）。
   * 記号をほかのファイル（別の packId）が使っている・同じファイルを前は別の記号で取り込んでいたら、何も保存せずに ValidationError
   */
  savePack(pack: ImportedPack, questions: readonly Question[]): Promise<void>;
  /** （PR 17）そのファイルの問題と情報を消す（学習記録は残る） */
  deletePack(packId: string): Promise<void>;
  /** 読み込めなかった（壊れた）レコードがあれば1回だけ報告する（{ count, subjects }。3.3） */
  takeSkippedReport(): Promise<SkippedQuestionsReport | null>;
  subscribe(listener: () => void): () => void;
}
```

`src/domain/learning/LearningRecordRepository.ts`
```ts
export interface LearningRecordRepository {
  addAnswer(answer: Answer): Promise<void>;
  /** （PR 13）まとめて足す（模試の終わり。1つのトランザクションで、知らせるのも1回。同じ ID は置き換え） */
  addAnswers(answers: readonly Answer[]): Promise<void>;
  /** すべての回答（時刻の順。取り消したものは除く。PR 32）。数千件の想定なので全件で扱う */
  findAnswers(): Promise<Answer[]>;
  findAnswersOf(id: QuestionId): Promise<Answer[]>;
  /** 読み込めなかった（壊れた）回答・ブックマーク・印のレコードの数を1回だけ報告する（以後は 0。3.3） */
  takeSkippedCount(): Promise<number>;
  /** すべてのブックマーク（外したものも。問題 ID の順） */
  findBookmarks(): Promise<Bookmark[]>;
  /** 同じ問題のブックマークは置き換える（外すときも消さない） */
  saveBookmark(bookmark: Bookmark): Promise<void>;
  /** （PR 20）すべての「自信なし」の印（外したものも） */
  findAnswerMarks(): Promise<AnswerMark[]>;
  /** （PR 20）同じ回答の印は置き換える（外すときも消さない） */
  saveAnswerMark(mark: AnswerMark): Promise<void>;
  /** バックアップの読み込み。回答・ブックマーク・印を1つのトランザクションで置き換える（途中で失敗したら元のまま） */
  replaceAll(data: { answers: readonly Answer[]; bookmarks: readonly Bookmark[]; answerMarks: readonly AnswerMark[] }): Promise<void>;
  subscribe(listener: () => void): () => void;
}
```
- 回答とブックマークは1つの読み取りのトランザクションで一緒に読んでメモリに持ち、足したとき・ほかのタブの通知で読み直す（`IndexedDbQuestionRepository` と同じ）。同じ ID の回答を2回足しても1つ（`put`）。

`src/domain/quiz/QuizSessionRepository.ts`（演習）と `src/domain/exam/MockExamRepository.ts`（模試。PR 13）
演習と模試は同じ `sessions` ストアに `kind`（`'practice'`・`'mock'`）で分けて置き、リポジトリは種類ごとに分ける（型を混ぜると、どの画面も種類で分けて扱うことになるため）。どちらも相手の種類のレコードは読まない（無いものとし、壊れたとは数えない。整理でも消さない）。
```ts
export interface QuizSessionRepository {
  findActive(): Promise<QuizSession | null>;  // 途中の演習（最大1つ。複数あれば最後に更新したもの）
  findById(id: string): Promise<QuizSession | null>;
  save(session: QuizSession): Promise<void>;
  /** 終わった演習を新しい順に keep 件だけ残す（途中の演習は消さない） */
  prune(keep: number): Promise<void>;
  /** 読み込めなかった（壊れた）演習のレコードのうち、まだ報告していないものの数（同じレコードは1回だけ数える。3.3） */
  takeSkippedCount(): Promise<number>;
  subscribe(listener: () => void): () => void;
}

export interface MockExamRepository {
  findActive(): Promise<MockExam | null>;  // 途中の模試（最大1つ。複数あれば最後に更新したもの）
  findById(id: string): Promise<MockExam | null>;
  /** 終わった模試（終わった日時の新しい順。結果の一覧に使うので消さない。1回で数 KB） */
  findFinished(): Promise<MockExam[]>;
  save(exam: MockExam): Promise<void>;
  takeSkippedCount(): Promise<number>;
  subscribe(listener: () => void): () => void;
}
```

```ts
// src/domain/shared/errors.ts
/** 保存データがこのアプリより新しい形式（新しい版で保存した後、古い版が開いた）。読み書きをすべてこれで断る */
export class NewerDataVersionError extends Error {}
/** この端末・ブラウザで保存領域（IndexedDB）が使えない */
export class StorageUnavailableError extends Error {}
```

実装:
- `IndexedDb*Repository`（本番）: 1つの DB の別々のストア（3.2）。
- `InMemory*Repository`（テスト・開発）: `Map` で持つ。
- 別のタブ・ウィンドウの変更は `BroadcastChannel('g-kentei-study:changes')` で知らせ合い、`subscribe` に流す（パソコンで2つ開いたとき用。iPhone のホーム画面版は1つ）。送るのは変わった記録の種類（`questions`・`learning`・`sessions`）だけで、問題 ID・教材の文は送らない（`infrastructure/indexeddb/changeChannel.ts`）。
- IndexedDB の実装は、どれも同じ形の約束のテスト（`src/testing/questionRepositoryContract.ts` など）を InMemory と一緒に通す。
- `IndexedDbQuestionRepository` は問題をメモリに持ち、保存・削除・ほかのタブの通知で読み直す。ほかのタブが新しい版で開いた後は、メモリに持った問題も返さない（`NewerDataVersionError`）。

### 3.2 IndexedDB の構成

- DB 名: **`g-kentei-study:main`**（同じドメインの mochimono-check と混ざらないよう、必ず `g-kentei-study:` で始める。3.6）
- 情報セキュリティマネジメント試験は別の DB **`g-kentei-study:sg`**（ストア・版・移行は同じ。4.10。PR 35）。変更の通知（BroadcastChannel）も `g-kentei-study:sg:changes` に分ける
- DB の版: `DB_VERSION = 3`（= 保存形式の `schemaVersion`。3.4）。版2（PR 20）で `answerMarks`、版3（PR 27）で `easyExplanations` を足した

| ストア | キー | インデックス | 中身 | 段階 |
|---|---|---|---|---|
| `questions` | `id`（`GK02-0003`・`T1-0001`） | `subject` | 問題（3.3。教材の問題も追加した問題も） | 1 |
| `textbooks` | `subject` | — | 取り込んだ冊の情報 | 1 |
| `answers` | `id`（UUID） | `questionId`・`answeredAt` | 回答 | 1 |
| `sessions` | `id`（UUID） | `kind`・`updatedAt` | 演習のセッション（`kind: 'practice'`）と模試（`kind: 'mock'`。PR 13） | 1 |
| `bookmarks` | `questionId` | — | ブックマーク | 2（ストアは版1で作っておく） |
| `questionPacks` | `packId` | `code`（一意） | 取り込んだ追加問題ファイルの情報（記号 `T1`・名前・問題数・取り込んだ日時。4.8） | PR 17（ストアは版1で作ってある） |
| `answerMarks` | `answerId` | — | 回答に付ける「自信なし」の印（2.4 `AnswerMark`） | PR 20（版2で足した） |
| `easyExplanations` | `questionId` | — | やさしい解説（`questionId`・`correctKey`・`body`・`point`・`terms`・`fileId`・`importedAt`。4.9）。教材の言い換えなのでバックアップに入れない | PR 27（版3で足した） |

- 教材の中身は `questions` だけにある。`answers`・`bookmarks`・`answerMarks` は問題 ID・回答 ID・記号・時刻・数値だけで、教材の文を持たない（バックアップをこの3つと設定から作れば教材が混ざらない）。`sessions` も問題の文は持たないが、学習診断から始めた演習の条件（`criteria.categories`）だけは大分類の名前を持つ（端末の中だけ。バックアップには入れない。PR 14）。
- 第2段階・第3段階で使うストアも版1で作っておく（空のストアは場所を取らず、段階ごとに DB の版を上げずに済む）。

### 3.3 レコードの形（版2）

例はすべて架空のもの。日時は UTC の ISO 8601 文字列、ID は `crypto.randomUUID()`（mochimono-check と同じ）。

`questions`
```json
{
  "id": "GK02-0003",
  "subject": "GK02",
  "number": 3,
  "majorCategory": "架空の大分類A",
  "minorCategory": "架空の小分類A-1",
  "difficulty": "standard",
  "stem": "架空のアルゴリズム「みかん法」の説明として、最も適切なものを1つ選べ。",
  "choices": [
    { "key": "a", "text": "架空の選択肢ア", "explanation": "架空の肢別解説ア" },
    { "key": "b", "text": "架空の選択肢イ", "explanation": "架空の肢別解説イ" },
    { "key": "c", "text": "架空の選択肢ウ", "explanation": "架空の肢別解説ウ" },
    { "key": "d", "text": "架空の選択肢エ", "explanation": "架空の肢別解説エ" }
  ],
  "correctKey": "c",
  "overallExplanation": "架空の総合解説。",
  "syllabusNote": "架空のシラバス 2099年版",
  "reference": null,
  "source": "textbook",
  "importedAt": "2026-12-16T12:00:00.000Z"
}
```
- 追加した問題（PR 17）は `"id": "T1-0001"`・`"number": 1`・`"source": "added"` で、`reference` にもとにした箇所が入る（`syllabusNote` は `null` のことが多い）。教材の問題と同じストア・同じ形なので、版は上げない。
- 肢別の解説の先頭の「ア：」と【正】【誤】の印は外して持つ（印は `correctKey` と同じ意味なので重ねて持たない。印の数と正答の一致は取り込みのときに確かめる。4.4）。

`textbooks`
```json
{ "subject": "GK02", "questionCount": 150, "problemCount": 0, "importedAt": "2026-12-16T12:00:00.000Z", "fileName": "（選んだファイルの名前）" }
```

`questionPacks`（PR 17 で使い始めた。ストアは版1で作ってあるので DB の版は上げない）
```json
{ "packId": "7a0c3f52-…", "code": "T1", "title": "架空の教科書 第1〜3章", "questionCount": 12, "problemCount": 0, "importedAt": "2026-12-17T12:00:00.000Z" }
```
- 読み書きは `QuestionMapper`（`packToRecord`・`packFromRecord`）。壊れたレコードは読み飛ばす（`console.warn` は項目の名前だけ。同じファイルを取り込み直せば作り直せる）。

`answers`
```json
{ "id": "6f1c2a8e-…", "questionId": "GK02-0003", "chosenKey": "b", "isCorrect": false,
  "answeredAt": "2026-12-16T12:03:10.000Z", "elapsedMs": 41250, "mode": "practice", "sessionId": "0b9e…" }
```

`sessions`（演習）
```json
{
  "id": "0b9e…", "kind": "practice",
  "criteria": { "subjects": ["GK02"], "difficulties": [], "status": "unanswered", "order": "shuffled", "limit": 10, "categories": [] },
  "retryOf": null,
  "questionIds": ["GK02-0003", "GK02-0017", "…"],
  "choiceOrders": ["cabd", "abcd", "…"],
  "results": [{ "kind": "answered", "answerId": "6f1c…", "chosenKey": "b", "isCorrect": false }, null, "…"],
  "position": 1,
  "startedAt": "…", "updatedAt": "…", "finishedAt": null
}
```
- `retryOf` は結果の画面からのやり直しなら `{ "sessionId": "…", "which": "wrong" }`（`"skipped"` も）。PR 8 で足した項目で、項目が無いレコード（PR 7 の版で保存したもの）は `null` として読む。読み方を広げただけなので DB の版は上げない。
- `criteria.categories` は分野の並び（`[{ "subject": "GK03", "major": "架空の大分類B" }]`。ふだんは `[]`）。PR 14 で足した項目で、項目が無いレコード（PR 13 までの版）は `[]` として読む（同じく版は上げない）。中身があるのは学習診断から始めた演習だけ。設定の `lastCriteria` も同じ形だが、出題条件（S2）では分野を選べないので、いつも `[]`。
- 分野の小分類（`"minor"`。問題の詳細から始めた同じ小分類の演習だけ）は PR 25 で足した項目。無ければ大分類のすべてとして読む（足しただけなので版は上げない）。名前は大分類と同じく端末の中だけに置き、バックアップには入れない。
- `criteria.status` の `"today"`（今日のメニュー）も PR 18 で同じく版を上げずに足した（演習のセッションだけ。設定の `lastCriteria` には入らない）。`criteria.order` の `"mixed"`（科目を混ぜる）も PR 29 で同じ。
- `timeBox`（`{ "limitMs": 300000, "spentMs": 42000 }` か null）は PR 31 で足した項目で、項目が無いレコードは null として読む。`criteria.status` の `"short"`（5分だけ解く）も PR 31。どちらも足しただけなので版は上げない。
- `criteria.status` の `"slow"`（時間がかかった問題。PR 21）も同じく、読める値を広げただけなので版は上げない。
- `criteria.status` の `"repeated"`（同じ誤りを繰り返した問題。PR 22）も同じく版は上げない。
- `criteria.status` の `"search"`（検索した問題。PR 24）も同じく版は上げない。探した語は保存しない（演習のセッションに残るのは問題 ID だけ。設定の `lastCriteria` にも入らない）。
- `criteria.status` の `"due"`（復習の日が来た問題）は PR 15 で足した値。読める値を広げただけなので版は上げない（演習のセッション・設定の `lastCriteria`・バックアップの設定で同じ）。
- `criteria.source`（`"all"`・`"textbook"`・`"added"`）は PR 17 で足した項目で、項目が無いレコード（PR 16 までの版）は `"all"` として読む（同じく版は上げない。設定の `lastCriteria` も同じ）。

`sessions`（模試。第3段階。PR 13 で使い始めた。版1のストアに新しい `kind` を足しただけなので DB の版は上げない）
```json
{
  "id": "4d2a…", "kind": "mock",
  "preset": { "questionCount": 29, "timeLimitMs": 1200000 },
  "questionIds": ["GK01-0012", "GK01-0140", "…"],
  "choiceOrders": ["cabd", "abcd", "…"],
  "selections": ["b", null, "…"],
  "flagged": [true, false, "…"],
  "timeSpentMs": [45000, 0, "…"],
  "position": 1,
  "startedAt": "…", "updatedAt": "…", "finishedAt": null,
  "outcomes": null
}
```
- `outcomes` は終わったときの採点の結果（`"correct"`・`"wrong"`・`"unanswered"`）。途中は `null`。読み書きは `MockExamMapper`。壊れたレコードは演習と同じく読み飛ばして数える（`SkippedRecordsService` は模試の数も足す）。
- バックアップには入れない（学習記録は模試で答えた回答 `mode: 'mock'` として入る）。

`bookmarks`（第2段階。PR 10 で使い始めた。ストアは版1で作ってあるので DB の版は上げない）
```json
{ "questionId": "GK02-0003", "bookmarked": true, "updatedAt": "…" }
```
- 読み書きは `BookmarkMapper`。壊れたレコードは回答と同じく読み飛ばして数える（ログは問題 ID だけ。ID が読めなければ「（ID 不明）」）。

`answerMarks`（PR 20。版2で足したストア）
```json
{ "answerId": "…", "questionId": "GK02-0003", "unsure": true, "updatedAt": "…" }
```
- 取り消した回答の印は `"retracted": true` を持つ（PR 32。取り消していなければ項目ごと無い）。足しただけなので版は上げない。バックアップも同じ形。
- 読み書きは `AnswerMarkMapper`。壊れたレコードはブックマークと同じく読み飛ばして数える（ログは問題 ID だけ）。
- 版1 → 版2 はストアを足すだけで、ほかのストアのレコードの形は変えない（`RECORD_MIGRATIONS` は空のまま）。

- 読み込みは mochimono-check の `fieldReaders`（`requireString` など）で1件ずつ確かめる。壊れたレコードは読み飛ばして `console.warn`（中身は出さない。回答・演習は ID だけ）し、画面に「読み込めない記録がありました」を1回出す（mochimono-check の `takeSkippedDataReport` と同じ考え方）。問題が壊れていたら、その科目を取り込み直すよう案内する。
  - 報告は `QuestionRepository.takeSkippedReport`（数と科目）・`LearningRecordRepository.takeSkippedCount`・`QuizSessionRepository.takeSkippedCount`・`MockExamRepository.takeSkippedCount`（数）。問題と回答はメモリに持つので1回の起動で1回だけ、演習は読むたびに読むので、まだ報告していないレコードの数（同じレコードは1回だけ数える）。
  - ホームは読み込みが終わってから `SkippedRecordsService.takeReport` を1回呼び、黄色の知らせを出す: 「読み込めない問題が2問ありました。GK02（機械学習）を取り込み直してください」（科目が分からなければ「教材を取り込み直してください」）・「読み込めない学習の記録が3件ありました。その記録は使わずに続けます」。

### 3.4 版と移行

- **DB の版 = 保存形式の `schemaVersion`**。形を変えるときは `DB_VERSION` を上げ、`src/infrastructure/serialization/migrations.ts` に移行を足す。
  - ストア・インデックスの追加は `onupgradeneeded` の中で、元の版から1つずつ（`UPGRADES[1]`、`UPGRADES[2]`…）行う。
  - レコードの形の変更は、ストアごとの移行関数（`RECORD_MIGRATIONS.answers[1]` など。「版 n のレコード → 版 n+1」）にし、`onupgradeneeded` のトランザクションの中でカーソルで書き換える（途中で失敗したら版も上がらず元のまま）。
  - **バックアップファイルの読み込みも同じレコードの移行関数を使う**（mochimono-check の「保存とバックアップで migrations を共用する」と同じ）。
- **アプリより新しい版の DB**（新しい版で保存した後、キャッシュに残った古い版が開いた）: `indexedDB.open` が `VersionError` になる。壊れたデータとは扱わず、`NewerDataVersionError` にして「新しいバージョンのデータです。再読み込みしてください」と［再読み込み］を出す（mochimono-check の 5.2 と同じ）。
- **ほかのタブが新しい版で開いた**: 古い接続に `versionchange` が届くので、接続を閉じて同じ表示を出す（開いたままだと新しい版の更新が止まるため）。
- **iPhone で裏から戻ったときに接続が切れる**ことがある（`InvalidStateError` など）。`idb.ts` は1回だけ開き直してからやり直す。
- 版を上げる手順は `database.ts` の `SCHEMA_UPGRADES`（キーは作る版。ストア・インデックス）と `migrations.ts` の `RECORD_MIGRATIONS`（キーは移行元の版。レコード）。移行に失敗したら版を上げるトランザクションごと中止し、開けない（`StorageUnavailableError`）。前の版のデータはそのまま残る。
- 問題（`questions`）は取り込み直せば作り直せるが、移行は学習記録と同じように書く（取り込み直しを求めないため）。

### 3.5 localStorage（小さいもの）

| キー | 中身 |
|---|---|
| `g-kentei-study:settings:v1` | `{ "schemaVersion": 1, "shuffleChoices": true, "fontSize": "standard", "examDate": "2027-03-01" \| null, "lastCriteria": { … } \| null, "lastBackupAt": "2026-12-17T12:05:00.000Z" \| null, "updatedAt": "…" }` |
| `g-kentei-study:sg:settings:v1` | 情報セキュリティマネジメント試験の `examDate`・`lastCriteria`・`lastBackupAt`（形は上と同じ。シャッフルと文字の大きさは上の設定を共通で使う。`CertificationSettingsStore`。PR 35） |
| `g-kentei-study:certification:v1` | 最後に選んだ資格（`g-kentei`・`sg`。無い・知らない値なら `g-kentei`。PR 35） |
| sessionStorage `g-kentei-study:stale-reload-at` | 新しい版で読み込み直した時刻（5.5。mochimono-check の `staleVersion.ts`） |

- `lastBackupAt` は PR 18 で足した（同じ `schemaVersion` のまま。無ければ null として警告なしで読む。日時として読めなければ壊れた項目として null）。
- `examDate` は PR 12 で足した（同じ `schemaVersion` のまま。無ければ試験日なしとして警告なしで読む。形式が違う・無い日付なら壊れた項目として試験日なし）。
- 読めない・壊れているときは既定値で動く（警告だけ。壊れた項目だけを既定値にし、ほかの項目は使う）。書けないときは、その起動の間は選んだ値を使う（mochimono-check の効果音の設定と同じ）。
- `schemaVersion` がアプリより新しければ既定値で動き、上書きしない（新しい版の設定を消さない）。
- 形を変えるときは `schemaVersion` を上げ、移行を足す（キーの `v1` はそのまま）。

### 3.6 同じドメインの mochimono-check との共有に注意

mochimono-check と同じ `<user>.github.io` で公開するので、ブラウザの保存領域（localStorage・sessionStorage・IndexedDB・Cache Storage・Service Worker の登録の一覧）は**2つのアプリで共有される**。

- 保存の名前（localStorage・sessionStorage のキー、IndexedDB の DB 名、BroadcastChannel の名前）は**必ず `g-kentei-study:` で始める**。名前は `src/infrastructure/storageKeys.ts` の1か所に集め、テストで全部が接頭辞で始まることを確かめる。
- **全消去は使わない**: `localStorage.clear()`・`sessionStorage.clear()` は ESLint で禁止。`indexedDB.deleteDatabase` は自分の DB 名にだけ使う。`caches.delete` は使わない（古いキャッシュの片付けは Workbox に任せる）。Service Worker の登録の一覧（`getRegistrations()`）を触らない。
- Workbox のキャッシュ名に `cacheId: 'g-kentei-study'` を付ける。Workbox の古いキャッシュの片付け（`cleanupOutdatedCaches`）は自分の範囲（scope `/g-kentei-study/`）のキャッシュだけを消すので、mochimono-check のキャッシュは消えない。
- Service Worker の scope は `/g-kentei-study/`（mochimono-check は `/mochimono-check/`）なので、互いの画面を横取りしない。
- iPhone のホーム画面に追加したアプリは、アプリごとに保存領域が分かれる（Safari 本体とも別）。Safari のタブで使うと、しばらく使わないとデータが消されることがあるので、ホーム画面に追加して使う（設定の画面に案内を出す）。

### 3.7 （第2段階）バックアップの形式

- 中身は学習記録と設定だけ。**問題の文・選択肢・解説・分類の名前は入れない**（問題は ID で参照する）。
- `app` はいつも `"g-kentei-study"`（同じドメインの mochimono-check などのファイルを読まないように）。`schemaVersion` は IndexedDB の版（`DB_VERSION`）と同じ（回答・ブックマーク・印は IndexedDB と同じレコードの形）。
- ファイル名: `g-kentei-study-backup-YYYYMMDD-HHmm.json`（情報セキュリティマネジメント試験は `g-kentei-study-backup-sg-YYYYMMDD-HHmm.json`）
- **いま選んでいる資格の記録だけ**を書き出す（PR 35）。`certification`（`"g-kentei"`・`"sg"`）を持ち、無いファイル（PR 34 まで）は G検定として読む（`schemaVersion` は同じ）。選んでいる資格と違えば読み込まない。知らない値は `corrupt`

```json
{
  "app": "g-kentei-study",
  "schemaVersion": 3,
  "certification": "g-kentei",
  "exportedAt": "2026-12-16T12:00:00.000Z",
  "answers": [ { "id": "…", "questionId": "GK02-0003", "chosenKey": "b", "isCorrect": false, "answeredAt": "…", "elapsedMs": 41250, "mode": "practice", "sessionId": "…" } ],
  "bookmarks": [ { "questionId": "GK02-0003", "bookmarked": true, "updatedAt": "…" } ],
  "answerMarks": [ { "answerId": "…", "questionId": "GK02-0003", "unsure": true, "updatedAt": "…" } ],
  "settings": { "shuffleChoices": true, "fontSize": "standard", "examDate": "2027-03-01" }
}
```
- 設定はシャッフル・文字の大きさ・試験日（`"YYYY-MM-DD"` か null）。前回の出題条件（`lastCriteria`）は入れない。試験日は PR 12 で足した（`schemaVersion` は同じ）ので、`examDate` の無いファイル（PR 11 の版で書き出したもの）は試験日なしとして読む。`examDate` があって日付として読めなければ `corrupt`。
- 版3（PR 27）は IndexedDB に `easyExplanations` を足しただけで、バックアップの中身は版2と同じ（やさしい解説は入れない。4.9）。
- `answerMarks` は版2（PR 20）で足した。版1のファイルには無く、印なし（すべて自信あり）として読む。版2のファイルで無ければ `corrupt`。印の回答 ID の重複も `corrupt`。
- 読み込みは全置き換え（確認ダイアログで「今の学習の記録（回答・ブックマーク）と設定は消え…」）。1件でも不正なら何も変えない。古い版のファイルは 3.4 のレコードの移行（`RECORD_MIGRATIONS` の `answers`・`bookmarks`・`answerMarks`・`settings`）で読む。途中のセッションは入れない（問題の順と位置だけなので、失っても困らない）。読み込んでも、この端末の演習（セッション）はそのまま残す。
- 読めないときの文言（理由ごとの決まった文。教材の文もファイルの中身も出さない）:
  - `other-app`（`app` が違う）: 「このアプリのバックアップファイルではありません」
  - `other-certification`（いま選んでいる資格と違う。PR 35）: 「いま選んでいる資格と違う資格のバックアップです。ホームの［資格］で切り替えてから、もう一度読み込んでください」
  - `newer`（`schemaVersion` がアプリより新しい）: 「新しいバージョンのアプリで書き出したファイルです。アプリを再読み込みして新しくしてから、もう一度読み込んでください」
  - `corrupt`（JSON でない・項目が足りない・回答の ID やブックマークの問題 ID の重複・値が違う）: 「バックアップファイルを読み込めませんでした。ファイルが壊れているか、形式が違います」（どこが違うかは `cause` に入れ、画面には出さない）
- 回答・ブックマークの問題がこの端末に無くても（教材を取り込む前の新しい端末など）読み込む。問題は ID で結びつくので、後から取り込めば記録が問題につながる。
- 書き出し・読み込みのブラウザ部分は mochimono-check の `BackupFileGateway`（共有シート／ダウンロード、ファイル選択）をそのまま使う。
- テストで「書き出した JSON に問題のレコードの項目（`stem`・`choices`・`overallExplanation` など）が無い」ことを確かめる。

---

## 4. 教材の取り込みの流れと、検証に失敗したときの扱い

### 4.1 全体の流れ

```
[S6 取り込み] PDFを選ぶ（複数可）
      │  input type=file accept="application/pdf" multiple
      ▼
 1冊ずつ順に（メモリを使いすぎないよう並行にしない）
   ├─ PdfJsReader.readPages(data)   … 端末の中で pdf.js がページの文字の断片を取り出す（4.2）
   │        進み具合「2冊目 34 / 77ページ」
   ├─ parseTextbook(pages)          … 問題の下書き（4.3）
   └─ validateTextbook(parsed)      … 合格した問題と問題点（4.4）
      ▼
 冊ごとの結果を表示「GK02 機械学習・数理統計　150問中150問」／問題点の一覧
 科目が分からない冊は、画面で科目を選ぶ
      ▼
 ［保存する］ … 冊ごとに1トランザクションで問題と冊の情報を保存（同じ ID は置き換え、学習記録には触らない）
      ▼
 [S1 ホーム]（科目の一覧に進み具合が出る）
```

- 取り込みの画面は開いたときに読み込む（pdf.js も「PDFを選ぶ」の後に読み込む）。
- 解析の途中で画面を離れたら中止する（`AbortSignal`）。保存の前なら何も変わらない。
- 教材はどこにも送らない。通信は pdf.js 本体と補助ファイル（日本語の文字の対応表 cmaps・標準フォント）を自分のサイト（GitHub Pages）から取るだけ。これらは大きいので Service Worker の先読み（precache）には入れず、**取り込みのときだけインターネット接続が要る**（取り込んだ後の演習はオフラインでできる。8.2 Q15）。オフラインで「PDFを選ぶ」を押したら「取り込みにはインターネット接続が必要です（教材は送信しません）」と出す。

### 4.2 PDF の読み取り（`PdfJsReader`）

```ts
// application/import/PdfReader.ts
export interface PdfReader {
  /** 全ページの大きさと文字の断片。開けない（壊れた・パスワード付き）なら FileReadError、pdf.js を読み込めなければ（オフライン）
   *  PdfLibraryLoadError、中止したら signal.reason */
  readPages(pdf: ArrayBuffer, onProgress?: (page: number, pages: number) => void, signal?: AbortSignal): Promise<PageText[]>;
}
```

- mochimono-check の `PdfJsReader` を直して使う（pdf.js の動的 import・worker の指定・補助ファイルの場所 `pdfAssetOptions`・文書を必ず破棄する `withDocument` はそのまま。ページの画像化は使わないので外す）。
- `page.getTextContent()` の各断片の `transform` を、`page.getViewport({ scale: 1 })` の `transform` と掛け合わせて、**左上が原点・y が下向き・単位 pt** の座標にしてから渡す（ページの回転があっても解析側は気にしなくてよい）。`width`・`height` も同じ単位。高さは掛け合わせた行列の文字の上向きの長さ（取れなければ pdf.js の `height`）。変換は pdf.js に依存しない関数（`infrastructure/pdf/pdfCoordinates.ts` の `toFragment`）にしてテストする。
- 中止（`AbortSignal`）は、ページを読む前ごとに確かめ、中止されたら読み込み中の文書もすぐ破棄する。中止のときは `FileReadError` でなく `signal.reason` を投げる（画面は何も出さずに戻る）。
- pdf.js の読み込み（動的 import）に失敗したら `PdfLibraryLoadError`（「PDF を読む部品を読み込めませんでした。取り込みにはインターネット接続が必要です（教材は送信しません）」）。オフライン用のキャッシュに入れないため（4.1）。
- 補助ファイルは、文字を取り出すのに要る cmaps・標準フォントだけを `pdfjs/` に置く（画像の復号の wasm・色の iccs は置かない）。
- 空白だけの断片は捨てる。ページの幅・高さ（A4 横なら約 842 × 595 pt）も一緒に渡す。
- 1ページ読むごとに `page.cleanup()`、最後に文書を破棄する。

### 4.3 解析の手順（`parseTextbook`）

要件の「抽出の手順」（実物6冊・900問で確かめた方法）をそのまま関数にする。数値はすべて `textbookFormat.ts` の名前付きの定数にし、実物での調整は手元の fixture テスト（4.7）で行う。

1. **左右に分ける**: 断片の x（左端）が `ページ幅 × 0.46` より小さければ左（問題）、以上なら右（答え・解説）。**行にまとめるより先に分ける**（左右の文字が同じ行に混ざらないように）。
2. **問題番号を見つける**: 左側で、4桁の数字だけの断片（`/^\d{4}$/`）で x < 90 のものを番号の候補にする。
3. **次に来るはずの番号だけを採る**: 番号は冊の中で 0001 からの連番なので、ページをまたいで「次に来るはずの番号」と一致する候補だけを採る（問題文が「2026年…」「1950年代…」で始まると、年が番号に見えるため）。
   - 取りこぼし1つで後ろの全部が失敗しないよう、次の番号が見つからないまま、それより大きく 150 以下の候補が左端に現れたら、そこから数え直し、飛んだ番号は欠番として報告する（年は 150 より大きいので数え直しの対象にならない）。
   - もう出た番号がまた現れたら（重複）、その問題の境目にはする（後ろの問題に混ぜない）が、次に来るはずの番号は進めない。検証で同じ番号の問題を両方とも不合格にする（どちらが正しいか分からないため。4.4）。
4. **上下の問題を区切る**: 番号の y から `14pt` 上（`番号の y − 14`）を、その問題の上端の境目にする（分類と難易度の行が番号より少し上にあることがあるため）。次の問題の境目、またはページの下端（下部の著作権表示の帯を除く）までがその問題。**最初の番号の境目より上はページの見出し**として問題に入れない。
5. **右側を問題ごとに分ける**: 右側は `正答：` の行で区切り、同じページの左側の問題に上から順に当てる（左右の枠の高さがそろっていなくても動くように。8.2 Q2）。`正答：` の前に短い見出し（番号・記号など。`ANSWER_PREFIX_MAX` の20字まで・句点を含まない）が同じ行にあってもよい（実物では右の枠の短い見出しが `正答：` と同じ行の左にあり、行の先頭で探す形では1問も見つからなかった。利用者に見せてもらった1冊で、この形で150問すべて合格することを確かめた）。最初の `正答：` より上は見出しとして除く。`正答：` の数がそのページの問題の数と違えば、そのページの問題を不合格にする（`answer-block-count`）。`正答：` の行が、左の番号の境目で区切った範囲から外れていれば参考として出す（`answer-block-position`。保存は止めない）。
6. **見出しと著作権表示を除く**: ページの上端の見出し（境目より上）と、下端の帯（`FOOTER_BAND`）の文字・著作権表示らしい行（`©`・`Copyright`・「無断転載」などを含む行）は問題に混ぜない。著作権表示らしい行を探すのはページの下端から `FOOTER_SEARCH_HEIGHT` の中だけ（解説の文中の「無断」などを消さないように）。科目コード（`GK0[1-6]`）は見出しから探し、いちばん多く出たものにする（同じ数なら見出しでは決めない）。
7. **行にまとめる**: 区切った範囲の断片を、y の近さ（文字の高さの半分以内）で行にまとめ、行の中は x の順に並べる（mochimono-check の `textLayout.ts` の考え方。少し離れた断片の間は空白1つ。表のタブは使わない）。番号の断片そのものは除く。
8. **左側を読む**:
   - 分類の行: 先頭から `難易度：` を含む行までをつなげ（改行されることがある）、`大分類 > 小分類 ｜ 難易度：基礎|標準|応用` として読む（`>`・`｜` は全角・半角の両方を受け付ける）。
   - 問題文: 分類の行の次から、`ア：` で始まる行の前まで。
   - 選択肢: `ア：` `イ：` `ウ：` `エ：` で始まる行から次の記号の行の前まで（複数行）。**次に来るはずの記号だけ**を区切りとみなす（文中の「イ：」で切らない）。
9. **右側を読む**: `正答：○`（ア〜エ）、`ア：【正】…` / `イ：【誤】…` の肢ごとの解説（複数行。同じく次の記号だけで区切る）、`総合解説：…`（複数行）、`対象：…`。
10. **行をつなげて文にする**: 折り返しの行は空白なしでつなぐ。前の行の終わりが英数字（と `.` `,` `;` `:` `!` `?` `)` `]`）で、次の行の始まりが英数字（と `(` `[`）なら空白を1つ入れる（英文の折り返し。`(X^TX)` と `^{-1}` のように記号で始まる行は空白なしでつなぐ）。行間が普段の 1.5 倍以上空いている・行頭が「・」「①〜⑳」「(1)」のときは改行を残す（長い解説を読みやすくするため。実物で調整する）。

科目コードは、見出しの `GK0[1-6]` → ファイル名の `GK0[1-6]`（1種類だけ含むとき）の順に探し、無ければ `null`（画面で選ぶ。8.2 Q1）。問題 ID は `科目コード-番号4桁`。

**印の探し方**（`labelMatch.ts`）: `正答：`・`ア：`〜`エ：`・`【正】`・`【誤】`・`総合解説：`・`対象：` は、字を普通の形に直し（NFKC。全角の `：` は半角の `:`、半角カナは全角に）、空白と幅の無い字を除いた「詰めた形」で探す（字の間に空白が入る・全角と半角が違う、といった PDF の作り方・取り出し方の違いに耐えるため）。問題文・解説の文は元のまま残し、印の後ろの文は元の文から切り出す。分類の行（`難易度：`）は今の形のまま。

### 4.4 検証（`validateTextbook`）

取り込みのたびに行い、結果を画面に出す。

| 単位 | 確かめること | 種類（`kind`） |
|---|---|---|
| 冊 | 科目が決まっている | `subject-unknown` |
| 冊 | 番号が 0001〜0150 で欠番が無い | `missing-number`（番号ごと） |
| 冊 | 同じ番号が2回出ない | `duplicate-number` |
| 冊 | 1冊 150問 | `count-mismatch` |
| 冊 | 問題が1問以上ある（教材の PDF でないものを選んだ） | `no-questions` |
| 問題 | 分類の行（大分類・小分類・難易度）が読める | `category-unreadable` |
| 問題 | 問題文がある | `stem-missing` |
| 問題 | 選択肢がア〜エの4つ | `choice-count` |
| 問題 | 肢ごとの解説がア〜エの4つ | `explanation-count` |
| 問題 | 総合解説がある | `overall-missing` |
| 問題 | `正答：` がある | `answer-missing` |
| 問題 | そのページの `正答：` の数が問題の数と同じ | `answer-block-count` |
| 問題 | 【正】の付いた肢がちょうど1つ | `correct-mark-count` |
| 問題 | 【正】の肢と `正答：` が同じ | `answer-mismatch` |
| 問題 | 同じ番号の問題がほかに無い（冊の `duplicate-number` の両方の問題） | `duplicate-number` |
| 問題 | 上の確かめを通ったうえで、`Question.create` で問題にできる（空の分類など） | `invalid-question` |
| 参考 | 難易度の内訳が 基礎45・標準75・応用30 | `difficulty-distribution`（保存は止めない） |
| 参考 | 大分類が5つで各30問 | `category-distribution`（保存は止めない） |
| 参考 | 「対象：」の行がある | `syllabus-missing`（保存は止めない） |
| 参考 | `正答：` の行が、左の番号の境目で区切った範囲の中にある | `answer-block-position`（保存は止めない） |

- 合格した問題だけを `Question.create` で問題にする。
- `answer-block-count` の問題は右側を当てていないので、右側の欄（肢ごとの解説・総合解説・正答・【正】）は調べない（同じ原因の問題点を並べない）。
- 難易度・大分類の内訳（参考）は、150問すべて合格したときだけ見る（欠けていれば内訳が違うのは当然なので）。
- 「150問中150問」の分母は 150（要件の形式）、分子は合格した問題の数。

### 4.5 検証に失敗したときの扱い

| 結果 | 画面 | 保存 |
|---|---|---|
| 全問合格（冊の問題点も無し） | 「✓ 150問中150問」 | ［保存する］ |
| 一部の問題が不合格 | 「⚠ 150問中148問（読めなかった2問は保存しません）」と、不合格の番号と理由の一覧（例「0042 肢ごとの解説がア〜エの4つそろっていません」） | ［保存する（1冊・148問）］（不合格の問題は保存しない。前に取り込んだ版があれば、その問題は前の版のまま残る） |
| 科目が分からない | 「科目が分かりませんでした」と科目の選択欄 | 選ぶまで保存できない |
| 問題が0件・開けない | 「✗ 教材の PDF として読めませんでした」／「✗ PDF を開けませんでした（パスワード付きの PDF は読めません）」 | 保存できない |
| 番号は見つかったが1問も合格しない | 「✗ 150問見つかりましたが、正しく読めた問題がありません」と、不合格の番号と理由の一覧 | 保存できない |
| 同じ科目の冊を2つ選んだ | 「同じ科目（GK02）が2冊あります。この冊を保存します／この冊は保存しません」 | 後から選んだ方を外す（［こちらを保存する］で選び直せる。選んだ冊を［外す］と残った冊を保存する） |

- 見つけた科目も冊ごとの結果に出し、科目の選択欄で選び直せる（見出しやファイル名を読み違えたときのため。8.2 Q1）。
- 複数の冊をまとめて選んだときは、冊ごとに結果を出し、保存できる冊だけをまとめて保存する（［保存する（6冊・898問）］）。科目が決まっていない冊・保存できない冊は数に入れない（冊のカードに理由を出す）。解析の途中は［解析が終わると保存できます］、保存できる冊が無ければ［保存できる冊がありません］で押せない。
- 選んだ冊は［外す］で一覧から外せる（解析中の冊を除く）。「PDF を選ぶ」をもう一度押すと、一覧に足す。
- 問題点・参考は種類ごとにまとめる（欠番・重複・参考の番号は「0003・0050 … ほか12問」）。一覧は最初の10行だけを出し、［残り n件を表示］で全部を出す。
- 保存したらホームに戻り「2冊・298問を保存しました」と出す（戻る・再読み込みではもう出さない）。
- 問題点の文言に教材の文は入れない（番号と理由だけ。スクリーンショットで相談しても教材が写らない）。
- **調査用の情報**: `正答：` の数が問題の数と合わないページがあれば、冊のカードに折りたたんだ「調査用の情報（教材の文は含みません）」を出す（最初の3ページ）。中身は数と字の種類だけ: ページ番号・問題の数・`正答：` として数えた行・右の行・「正答」「答」を含む行・左の「正答」を含む行（境目からはみ出していないか）と、問題ごとの右の先頭の行・最初の「答」の前後の**字の種類の並び**（`textShape`。印に使う字と ASCII の記号だけそのまま、ほかは「漢」「か」「カ」「A」「0」「_」、普通でない字は `U+XXXX`）。実物を手元で調べられないので、スクリーンショットで原因を相談するためのもの。fixture テストでも同じ情報を出す。
- 不合格の問題があっても演習は始められる（その問題が出ないだけ）。科目の一覧に「148 / 150問」と出し、取り込み直しを促す。
- 不合格を保存しない理由: 選択肢や解説が欠けた問題を出すと、誤った採点・読めない解説になり、学習に害がある。合格分を保存できる理由: 1問の読み取りの不具合で1冊全部が使えなくなるのを避ける（8.2 Q3）。

### 4.6 再取り込み

- 同じ科目の PDF を取り込み直すと、合格した問題を同じ ID で置き換える（`saveTextbook` は upsert で、消さない）。冊の情報（取り込んだ日時・問題の数）も新しくする。
- **学習記録は問題 ID で結びついているので残る**。問題の文が変わっていても（教材の改訂など）、ID が同じなら同じ問題として記録を引き継ぐ（8.2 Q13）。
- 冊を消す（設定の画面「この科目の問題を削除」）と、問題と冊の情報だけを消す。学習記録は残り、取り込み直せばまた結びつく。

### 4.7 テスト（架空の教材だけで）

- `src/testing/fictionalTextbook.ts`: 架空の問題（例「架空のアルゴリズム『みかん法』…」）を、実物と同じ配置の `PageText[]` にする補助。A4 横のページ、左右の枠、1ページに2問、上部の見出し（`GK02` 入り）・下部の著作権表示らしき行、分類の行の折り返し、複数行の選択肢・解説、番号より少し上にある分類の行を再現する。壊し方（選択肢を1つ消す・【正】を2つにする・番号を飛ばす・問題文を「2026年…」で始める など）を引数で選べる。右側の印の書き方（`labelStyle`: `正答：` の左に番号・印の字の間に空白・半角）も選べる。
- `TextbookParser.test.ts` / `TextbookValidator.test.ts`: 上の補助で、全問合格・各問題点の種類・年の誤認・数え直し・改行の規則・見出しと著作権表示の除外・左右の分け方を確かめる。
- `PdfJsReader.fixture.test.ts`: `tests/fixtures/*.pdf`（実物。コミットしない）があるときだけ、6冊それぞれが「150問すべて合格・冊の問題点なし」になることを確かめる。期待値ファイルは作らない（検証そのものが期待値になる。実物の情報を含むファイルを増やさない）。**失敗の表示は番号と種類だけ**にし、教材の文を出さない（CI では常にスキップ）。
- `src/testing/minimalPdf.ts`: テストの中で小さな PDF をメモリに作る補助（ファイルにしない）。フォントを埋め込まず、文字の幅（`/W`）と文字の対応（`/ToUnicode`）だけを持つ（日本語のフォントを入れると大きくなるため）。日本語の既定の対応表（`UniJIS-UCS2-H`）を使う形も作れ、pdf.js が cmaps を読むかを確かめられる。ページの回転（`/Rotate 90`）も作れる。
- `PdfJsReader.node.test.ts`: 本物の pdf.js（Node 用の legacy 版）で上の PDF を読み、座標の変換（回転したページも）・cmaps・進み具合・中止・壊れたデータ・pdf.js を読み込めないときを確かめる。**架空の教材を PDF にして、読み取り → 解析 → 検証で150問すべて合格する**こと（印の書き方を変えた形も）を確かめる（実物でない分、配置の揺れは実物と違いうる。実物は fixture テストと実機で確かめる）。
- Node の API を使うテスト（`*.node.test.ts`・`*.fixture.test.ts`）は `tsconfig.test-node.json` で型を確かめる（アプリの型に Node の型を混ぜない）。

### 4.8 問題の追加（教科書から Claude が問題を作る。8.2 Q16）

教材の PDF の900問のほかに、あとで問題を追加する。もとにするのは6冊の PDF とは別の、教科書のようなもの（問題集ではない）。利用者が教科書を会話で Claude に見せ、Claude がそこから4択の問題を作る。

#### 決めごと
- **教科書も「教材」として同じルールで扱う**（CLAUDE.md）。教科書の中身と、そこから作った問題は**リポジトリに入れない**（作った問題は教科書を言い換えたもの・一部を変えたものに当たる）。アプリは取り込みの仕組みだけを持ち、問題は利用者が端末で取り込む（PDF と同じ考え方）。
- **Claude に見せるのは会話の中だけ**（8.2 Q16 で例外として認めた）。見せてもらった教科書は問題を作るためだけに使い、リポジトリ・コミット・プルリクエスト・Issue・Web の検索には写さない。アプリから外部のサービスに送ることはしない（アプリの中の決まりは変わらない）。
- 問題と解説は、理解を確かめる形にして Claude が自分の言葉で書く。教科書の文を長くそのまま写さない。
- **解説は初心者向けに書く**（8.2 Q24）。肢ごとの解説・総合解説は、専門用語に短い説明を添え、「なぜ正しいか・なぜ違うか」を1〜3文で書く。たとえ話は総合解説に1つまで。あわせて、同じ問題のやさしい解説（4.9）もやさしい解説ファイルにして渡す（追加問題ファイルと一緒に選んで取り込める）。

#### 流れ
```
利用者: 教科書の範囲（ページの写真・PDF など）を会話で見せる。次に使う記号（T1, T2, …）を伝える（設定の画面に取り込み済みの記号が出る）
  ▼
Claude: 4択の問題を作り、追加問題ファイル（private/<記号>.gkq.json）に書く。下の「検証」と同じ確認（`npm run check:pack`）を手元で通してから、ファイルとして利用者に渡す。コミットはしない
  ▼
利用者: iPhone の「ファイル」に保存 → S6（取り込み）で選ぶ → 検証の結果を見て保存
  ▼
演習・出題条件・診断にそのまま出る（模試には出さない）
```

#### 追加問題ファイル
- 問題を JSON にしたファイル（拡張子 `.gkq.json`）。S6 で PDF と一緒に選べ、端末の中で検証して IndexedDB に保存する。リポジトリに置くのは形式（型・検証）と、架空の問題を使うテストだけ。
- 作ったファイルの置き場所は、リポジトリの外か `private/`。`*.gkq.json` と `private/` は `.gitignore` 済みで、教材チェック（7.2）でも見つけたら失敗させる。
- 形式（版1。例は架空のもの）:

```json
{
  "format": "g-kentei-study/questions",
  "schemaVersion": 1,
  "packId": "（UUID）",
  "code": "T1",
  "title": "架空の教科書 第1〜3章",
  "createdAt": "2026-12-17T12:00:00.000Z",
  "questions": [
    {
      "id": "T1-0001",
      "subject": "GK02",
      "majorCategory": "架空の章A",
      "minorCategory": "架空の節A-1",
      "difficulty": "standard",
      "stem": "架空の問題文",
      "choices": [
        { "key": "a", "text": "架空の選択肢ア", "explanation": "架空の肢別解説ア" },
        { "key": "b", "text": "架空の選択肢イ", "explanation": "架空の肢別解説イ" },
        { "key": "c", "text": "架空の選択肢ウ", "explanation": "架空の肢別解説ウ" },
        { "key": "d", "text": "架空の選択肢エ", "explanation": "架空の肢別解説エ" }
      ],
      "correctKey": "c",
      "overallExplanation": "架空の総合解説",
      "reference": "架空の教科書 第2章 2.3（p.45）",
      "syllabusNote": null
    }
  ]
}
```

- **問題の形は教材の PDF の問題と同じ**（4択・肢ごとの解説・総合解説）。画面・記録・出題はそのまま使える。
- **科目**: 問題ごとに GK01〜GK06 のどれかを Claude が内容から選ぶ。**分類**: 大分類・小分類は教科書の章・節など、作るときに決める（教材の PDF の分類と名前が違えば、診断では別の分野として出る）。**難易度**: 基礎・標準・応用を Claude が付ける。
- **ID**: `<記号>-<4桁>`（例 `T1-0001`）。記号はファイルごとに `T1`・`T2`… と増やす。科目を ID に入れないので、作り直して科目を直しても記録が切れない。
- **出どころの表示**: 追加した問題は演習の画面に小さく「追加」の印を出し、解説の最後に「もとにした箇所: 第2章 2.3（p.45）」を出す（Claude が作った問題なので、教科書と照らして確かめられるように）。`Question.source`（`'textbook' | 'added'`）で区別し、出題条件で「教材だけ／追加だけ」に絞れる。
- **検証**: 教材の問題と同じ `Question.create`（選択肢4つ・正答が選択肢のどれか・文が空でない）に、ファイル単位の確認を足す: 形式名と版、記号の形（`T` と数字）、ID がその記号で始まる・重複しない、教材の問題の ID の形（`GK0x-0000`）を使っていない、**同じ記号を別のファイル（別の `packId`）がすでに使っていない**。不合格の問題は保存せず、合格した問題は保存できる（4.5 と同じ）。
- **直すとき**: 同じ `packId`・記号のファイルを Claude が作り直し、取り込み直すと、そのファイルの問題を置き換える（ファイルから無くなった問題は消す。学習記録は ID で残る）。間違った問題は作り直したファイルで直す（アプリの中では編集しない）。
- 取り込んだファイルの情報（`packId`・記号・名前・問題数・取り込んだ日時）は `questionPacks` ストアに持ち、設定の画面の「教材データ」に出す（次に使う記号が分かるように）。ファイルを消すと、その問題と情報だけを消す（学習記録は残る）。
- 学習記録・バックアップは教材の問題と同じ（ID で参照し、バックアップに問題は入れない）。追加問題ファイルそのものはアプリから書き出さない（教材データの書き出し機能を作らないルール）。利用者がファイルを手元に持っておく。
- 実装は第1段階の後（7章 #17）。形式の検証は純粋な関数（`domain/question/questionPack.ts`）にし、Claude がファイルを作ったときにも同じ検証を手元で動かせるようにする（`npm run check:pack <ファイル>`）。

#### 実装で決めたこと（PR 17）
- **選ぶ欄**: S6 に［PDF を選ぶ］とは別に［追加問題ファイルを選ぶ］（PR 27 で［追加問題・やさしい解説のファイルを選ぶ］）を置く。追加問題ファイルの欄は種類で絞らない（`accept` を付けない。iOS の「ファイル」では `.json` を指定すると JSON のファイルが選べなくなるため。バックアップの読み込みと同じ）。名前が `.json` で終わるファイルは追加問題ファイルとして読み（`isPackFileName`。iOS が名前に「 2」などを足しても読めるよう `.gkq.json` までは見ない）、それ以外は PDF として読む。どちらの欄で選んでも同じ。追加問題ファイルは pdf.js を使わないので、オフラインでも取り込める。
- **検証**（`validateQuestionPack(raw, imported)`）: 先にファイルの形（JSON か・オブジェクトか・`format`・`schemaVersion`）を見て、違えば問題は見ない。アプリより新しい版なら「新しい版（2）の追加問題ファイルです。アプリを再読み込みして…」。次に `packId`（UUID）・`code`・`title`・`createdAt`・`questions`（1問以上）。問題ごとには、ID の形（`T1-0001`）・教材の問題の ID の形でない・ファイルの記号で始まる・重複しない（同じ ID が2つあれば両方とも不合格）を見てから `Question.create`（`source: 'added'`。`syllabusNote` と `reference` は項目が無ければ `null` と読み、`reference` が空なら不合格）。ファイルの問題点が1つでもあれば保存できない。問題点の文言（`ui/format/packReport.ts`）は ID（読めなければ「n問目」）・項目の名前・種類だけ。
- **記号の重なり**: 取り込み済みのほかのファイル（別の `packId`）が同じ記号を使っていれば保存できない（「記号 T1 は取り込み済みのほかのファイルが使っています。別の記号で作り直してください」）。同じファイル（同じ `packId`）を前と違う記号で選んでも保存できない（「このファイルは記号 T1 で取り込み済みです。同じ記号で作り直してください」）。一度に選んだ中で記号か `packId` が重なる2つは、どちらも保存しない（どちらかを外すまで「同じ記号（T1）か同じファイルが2つあります…」）。保存の直前（`TextbookImportService.save`）とトランザクションの中（`savePack`）でもう一度確かめる。
- **置き換え**: 取り込み直すと、その記号の問題をすべて消してから、今回合格した問題を入れる（今回不合格だった問題も消える。直したファイルを取り込み直せば戻る）。冊と追加問題ファイルは、冊を先に保存する。
- **消す**: 教材の冊を消しても、同じ科目の追加した問題は消さない。追加問題ファイルを消すと、その記号の問題とファイルの情報だけを消す。
- **次に作るファイルの記号**（`nextPackCode`）: 取り込み済みの記号と、学習記録（回答・ブックマーク）に残っている追加した問題の記号（`LearningService.recordedPackCodes`）の、数字のいちばん大きいものの次。消したファイルの記号を別のファイルに使うと、前の問題への回答が新しい問題に結びついてしまうので避ける。設定の画面のこの記号を Claude に伝えてファイルを作る（消したファイルと同じ記号のファイルを別の `packId` で作って取り込むことはアプリでは断れないので、作る側で守る）。
- **出題**: 出題条件の `source`（すべて・教材だけ・追加だけ。2.5）で絞る。S2 の「出どころ」は追加問題ファイルがあるときだけ出す。ホーム・S2 の「教材がまだありません」と科目のチップの「未取り込み」は教材の冊だけで決める。模試には出さない（`selectForMockExam`。2.6）。診断・間違いノート・復習・ブックマークは教材の問題と同じに扱う（分類の名前が違えば別の分野）。
- **`npm run check:pack <ファイル>…`**（`scripts/check-pack.mjs`）: 取り込みと同じ `validateQuestionPack` と同じ文言を、Vite の `runnerImport` で Node から動かす。出すのはファイル名・記号・問題数・問題点だけで、名前（`title`）と問題の文は出さない。取り込み済みの記号との重なりは端末の中にしか無いので見ない（S6 で見る）。名前が `.gkq.json` で終わらなければ注意を出す。終了コードは全部合格で 0、問題が1つでもあれば 1、ファイルの指定が無ければ 2。

### 4.9 やさしい解説（Claude が初心者向けに書き直す。8.2 Q24）

教材の解説は初学者には難しいので、問題ごとに「やさしい解説」を足せるようにする。教材の PDF の900問と追加した問題（4.8）の両方が対象。教材の解説は書き換えず、上に足して出す。

#### 決めごと
- **やさしい解説も教材を言い換えたものに当たる**ので、リポジトリに入れない（CLAUDE.md）。アプリは取り込みと表示の仕組みだけを持ち、中身は利用者が端末で取り込む（4.8 と同じ考え方）。
- **Claude に見せるのは会話の中だけ**（8.2 Q24 で例外を広げた）。利用者が問題と解説（PDF の該当ページの写真・画面のコピーなど）を会話で見せ、Claude がやさしい解説を書く。見せてもらった教材は解説を書くためだけに使い、リポジトリ・コミット・プルリクエスト・Issue・Web の検索には写さない。アプリから外部に送らないことは変わらない。
- Claude は自分の言葉で書き、教材の解説の文を長くそのまま写さない。正誤の判断は教材の正答に合わせる（変えない）。
- 1回の会話で 10〜20問ずつ進める（1ファイルに何問でもよい）。

#### 流れ
```
利用者: 問題と解説を会話で見せる（例「GK01 の 0001〜0020」）
  ▼
Claude: やさしい解説ファイル（private/<名前>.gke.json）に書く。`npm run check:pack` で検証してから、ファイルとして渡す。コミットはしない
  ▼
利用者: iPhone の「ファイル」に保存 → S6 の［追加問題・やさしい解説のファイルを選ぶ］で選ぶ → 検証の結果を見て保存
  ▼
演習（S3）・問題の詳細（S5）・模試の結果（S11）の解説の一番上に「やさしい解説」が出る
```

#### 中身（1問ぶん）
- **やさしい解説**（`body`）: かみくだいた説明。身近なたとえを入れてよい。数段落まで（改行で段落を分ける）。
- **ひとことポイント**（`point`）: 覚えることを1行で。省ける（`null`）。
- **用語**（`terms`）: 出てきた専門用語と短い説明（0〜8個）。

#### やさしい解説ファイル（`.gke.json`）
- 形式（版1。例は架空のもの）:

```json
{
  "format": "g-kentei-study/explanations",
  "schemaVersion": 1,
  "fileId": "（UUID）",
  "title": "やさしい解説 GK01 0001〜0020",
  "createdAt": "2026-12-20T12:00:00.000Z",
  "items": [
    {
      "questionId": "GK01-0001",
      "correctKey": "c",
      "body": "架空のやさしい解説。",
      "point": "架空のひとことポイント",
      "terms": [{ "term": "架空の用語", "meaning": "架空の用語の説明" }]
    }
  ]
}
```

- `questionId` は教材の問題（`GK01-0001`）か追加した問題（`T1-0001`）の ID。`correctKey` は書いたときの正答の記号（a〜d）。
- **検証**（`domain/question/easyExplanationFile.ts` の `readEasyExplanationFile`）: ファイルの形（JSON・`format`・`schemaVersion`。新しい版は読まない）・`fileId`（UUID）・`title`・`createdAt`・`items`（1件以上）。1件ごとに、ID の形・同じ ID が2つ（両方とも不合格）・`correctKey`・`body`（空でない・2000字まで）・`point`（無ければ `null`・200字まで）・`terms`（8個まで・用語40字・説明200字まで）。**取り込み済みの問題で正答の記号が違えば不合格**（教材が改訂された・別の問題の解説を書いた）。まだ取り込んでいない問題のやさしい解説は保存してよい（後で冊を取り込めば出る）。問題点の文言は ID（読めなければ「n件目」）・項目の名前・種類だけ（4.8 と同じ。`ui/format/easyExplanationReport.ts`）。
- **保存**: 問題 ID ごとに置き換える（後から取り込んだほうが勝つ）。ファイルを単位にしない（同じ問題を書き直したファイルを取り込めば直る）。`easyExplanations` ストア（キー `questionId`。DB の版3）。
- **表示**: 問題の正答の記号と `correctKey` が同じときだけ出す（取り込み直して正答が変わったら出さない）。演習（S3）・問題の詳細（S5）・模試の結果（S11）の `ExplanationList` の一番上に、枠で囲んだ「やさしい解説」（本文 → 「ひとことポイント」 → 「用語」の一覧）を出す。教材の解説はその下にいつもどおり出す。
- **用語カード**（PR 34。S15。`domain/question/TermDeck.ts`）: やさしい解説の用語をカードで見返す。
  - `termCards(questions, explanations): TermCard[]` … いまある問題のやさしい解説（正答の記号が同じものだけ）の用語を、用語ごとにまとめる。全角・半角、大文字・小文字、空白の違いは同じ用語とみなす。説明が違えば並べて出す。
  - `TermDeck` … 並べ替えて `TERM_ROUND_SIZE`（20語。`src/config/terms.ts`）ずつの回に分ける。`remember()`（覚えた。外す）・`later()`（まだ。その回の最後に回す）・`nextRound()`。
  - 「覚えた」「まだ」は**保存しない**（記録は回答だけ。2.1）。画面を離れると最初から。
- **消す**: 設定の画面の「教材データ」に「やさしい解説 n問ぶん」と［消す］（確認ダイアログ。すべて消す）。教材の冊・追加問題ファイルを消しても、やさしい解説は消さない（取り込み直せばまた出る）。
- **バックアップに入れない**（教材の言い換えなので。ファイルは利用者が手元に持つ）。検索（S14）の対象にも入れない。
- **読み分け**: S6 で選んだ `.json` のファイルは、中の `format` で追加問題ファイルかやさしい解説ファイルかを分ける（`detectJsonFileKind`）。どちらでもなければ追加問題ファイルとして検証する（「追加問題ファイルではありません」）。
- `npm run check:pack <ファイル>…` は両方の形式を同じように検証する（取り込み済みの問題との照らし合わせは端末の中でだけ）。名前が `.gke.json` で終わらなければ注意を出す。

### 4.10 資格の切り替え（情報セキュリティマネジメント試験。8.2 Q32。PR 35）

G検定のほかに、情報セキュリティマネジメント試験（SG）も同じアプリで勉強できるようにする。ホームの左上の［資格］で切り替える（5.3 D3）。

#### 決めごと
- **問題・学習記録・演習・模試・試験日は資格ごとに分ける**。資格ごとに別の IndexedDB（3.2）を使い、G検定の DB（`g-kentei-study:main`）はそのまま（移行も版上げもない）。1つの DB の中で絞り込む形にしないのは、絞り忘れで混ざらないようにするため
- 資格の型は `CertificationCode`（`'g-kentei' | 'sg'`。`domain/question/Certification.ts`）。模試（`exam`）と紛れないよう「exam」とは呼ばない。資格ごとの名前・見出し・問題の入れ方・模試の長さと比・本番のペースは `src/config/certifications.ts` の `CERTIFICATIONS`
- SG の問題は PDF から取り込まず、**追加問題ファイル（4.8）だけ**で入れる。公開されている過去問も教材と同じ扱いにする（CLAUDE.md）: Claude が会話で見て傾向だけを使い、問題は自分の言葉で新しく作る。過去問の文も、作った問題も、リポジトリに入れない
- 選択肢は4つのまま。本番の科目B は選択肢が4つより多いことがあるが、4択で作る（`Question` の形・解説・シャッフルをそのまま使える）

#### 科目（SG）
| コード | 科目 | 本番 |
|---|---|---|
| SG01 | 情報セキュリティの考え方と攻撃 | 科目A |
| SG02 | 情報セキュリティの管理 | 科目A |
| SG03 | 情報セキュリティの対策と技術 | 科目A |
| SG04 | 法務 | 科目A |
| SG05 | 関連分野（IT・マネジメント・経営） | 科目A |
| SG06 | 事例問題 | 科目B |

#### 問題 ID と、違う資格のファイル
- 追加問題ファイルの記号は、G検定が `T1`、SG が `S1`（問題 ID は `S1-0001`）。**ID だけで資格が分かる**（`certificationOfQuestion`）。記号の資格と違う科目の問題は不合格（`invalid-field subject`）
- いま選んでいる資格と違うファイルは保存できない（追加問題ファイル・やさしい解説ファイルの問題点 `other-certification`、バックアップの `other-certification`。どれも［資格］での切り替えを案内する）。`npm run check:pack` は資格を決めずに調べるので断らない
- 次に作るファイルの記号（`nextPackCode`）は資格ごとに数える

#### 資格で変わるところ
- 取り込んだ科目（`importedSubjects`。S1 のカード・S2 の科目）: G検定は取り込んだ冊、SG は追加した問題のある科目
- 模試（2.6。`MockExamRule`）: G検定は教材の PDF の問題から均等、SG は追加した問題から比で選ぶ。60問のとき SG01〜SG06 で 8・8・10・6・16・12問（科目A 48問・科目B 12問。科目A の中の割合は、公開されている問題の並びに合わせた目安）。長さは 15問・30分／30問・60分／60問・120分。並びは科目の順なので科目B が最後に来る
- 模試の科目ごとの得点: 追加した問題は ID に科目が無いので、`MockExam.result(subjectOf)`・`mockExamTrend(…, { subjectOf })` に問題から探す `subjectLookup(questions)` を渡す。ファイルを消した後は、その問題は科目ごとの得点に入らない（合計はそのまま）
- 時間がかかった問題（2.4。`slowAnswerMsOf(subject)`）: G検定は60秒、SG の科目A は2分、科目B は7分30秒。解くペースは本番の平均2分と比べる
- 「追加」の印（S3・S5 など）と「出どころ」（S2）は、追加した問題しか無い SG では出さない

#### 組み立て
- `createServices({ certification })` が、その資格の DB・変更の通知・設定でサービスを作る。`createServicesByCertification`（`main.tsx`）が資格ごとに1回だけ作り、`App` が選んだ資格のサービスを `ServiceProvider` に渡す。`key` を資格にして、切り替えたら画面をすべて作り直す（前の資格の読み込み・入力を残さない）
- 最後に選んだ資格は `CertificationStore`（localStorage。3.5）に持つ。ほかのタブで切り替えても、開いている画面は変えない

---

## 5. 画面

### 5.1 画面一覧

| # | 画面 | URL（ハッシュ） | 主な内容 | 段階 |
|---|---|---|---|---|
| S1 | ホーム | `#/` | 一番上に「続きから」。その下に今日の復習（第2段階〜）、試験までの日数と今日の目標（第2段階）、科目の一覧（進み具合と正答率） | 1 |
| S2 | 出題条件 | `#/quiz/new`（`?subject=GK02` などで選んだ状態で開く） | 科目・難易度・対象・順番・問題数を選び、「該当 n問」を見て始める | 1 |
| S3 | 演習 | `#/quiz` | 1問ずつ。タップで即採点・解説。1つの画面の中で問題を切り替える（画面遷移を挟まない） | 1 |
| S4 | 演習の結果 | `#/quiz/result/:id` | 正解数・問題ごとの ○×・もう一度 | 1 |
| S5 | 問題の詳細 | `#/questions/:id` | 問題・正解・解説・自分の回答の履歴（読むだけ）。結果・間違いノートから開く | 1 |
| S6 | 教材の取り込み | `#/import` | PDF を選ぶ → 解析 → 検証の結果 → 保存（4章） | 1 |
| S7 | 設定 | `#/settings` | 選択肢のシャッフル、文字の大きさ、教材データ（取り込み済みの冊・取り込み・削除）、この端末の保存、版。第2段階で試験日・バックアップ | 1 |
| S8 | 間違いノート・ブックマーク | `#/notebook` | 2つのタブ。科目ごとの数と一覧、そこから演習を始める | 2 |
| S9 | 模試の準備 | `#/exam` | 145問100分／58問40分／29問20分を選ぶ。過去の結果 | 3 |
| S10 | 模試 | `#/exam/run` | 残り時間・選ぶだけ（採点しない）・前後の移動・見直しの印・問題の一覧 | 3 |
| S11 | 模試の結果 | `#/exam/result/:id` | 得点・科目ごと・全問の解説をまとめて | 3 |
| S12 | 学習診断 | `#/stats` | 科目・大分類・難易度ごとの正答率と、次にやるべき分野 | 3 |
| S13 | 学習カレンダー | `#/calendar` | 続いた日数と、直近13週の日ごとの回答数（色の濃さ）（PR 19） | — |
| S14 | 問題の検索 | `#/search`（`?q=` に語） | 問題文・選択肢・解説・分類・問題 ID から探し、当たった箇所を見て問題の詳細へ。当たった問題をまとめて解く（PR 24） | — |
| S15 | 用語カード | `#/terms` | やさしい解説の用語を1語ずつ出し、意味を思い出してからめくる（PR 34） | 3 |
| D1 | 確認ダイアログ | （各画面の上） | 教材の削除・バックアップの読み込み・演習のやめ方など | 1 |
| D2 | 問題の一覧シート | （S10 の上） | 番号の格子（答えた／見直す／未回答） | 3 |
| D3 | 資格の切り替え | （S1 の上） | G検定・情報セキュリティマネジメント試験を選ぶ（PR 35） | — |
| E | エラーの画面 | — | 想定外のエラー・新しいバージョンのデータ・保存領域が使えない（5.5） | 1 |

- 毎日使う画面（S1〜S5・S8）は最初に読み込み、S6・S7 と第3段階の画面はルートの `lazy` で開いたときに読み込む（mochimono-check と同じ。プリキャッシュに入るのでオフラインでも開ける。pdf.js だけは除く）。

### 5.2 画面遷移

```
                       ┌───────────── 戻る ─────────────┐
                       ▼                                 │
 [S1 ホーム] ──「続きから」────────────────▶ [S3 演習] ──最後の問題の「結果を見る」──▶ [S4 結果]
   │  │  │                                      ▲   │×（中断。保存済み）            │  │
   │  │  └─科目のカード／「問題を解く」─▶ [S2 出題条件] ─「n問で始める」─┘   ▼             │  │
   │  │                                                    [S1]            │  │
   │  │                                  「間違えた問題をもう一度」「とばした問題を解く」─┘  │
   │  │                                               問題の ○× をタップ ─▶ [S5 問題の詳細]
   │  └─「⚙」─▶ [S7 設定] ─「教材を取り込む」─▶ [S6 取り込み] ─保存─▶ [S1]
   │
   └─（教材が無いとき）「教材を取り込む」─▶ [S6]

 第2段階: [S1] ─「今日の復習」「間違いノート」─▶ [S8] ─「解く」─▶ [S3]、一覧の問題 ─▶ [S5]
 第3段階: [S1] ─「模試」─▶ [S9] ─▶ [S10] ─「終了して採点」／時間切れ ─▶ [S11] ─問題 ─▶ [S5]
          [S1] ─「学習診断」─▶ [S12] ─「この分野を解く」─▶ [S3]
          [S1] ─「学習カレンダー」─▶ [S13]（PR 19。読むだけ）
          [S1] ─ヘッダーの「🔍」─▶ [S14 問題の検索] ─問題 ─▶ [S5]、「n問を解く」─▶ [S3]（PR 24）
          [S1] ─「用語カード」─▶ [S15]（PR 34。やさしい解説の用語があるとき）
```

- S3 は1つのルートで、問題の切り替え・採点・解説の表示は画面の中で行う（1問ごとに画面遷移を挟まない）。現在の問題はセッション（IndexedDB）にあり、URL には入れない（戻る・再読み込みでも同じ問題に戻る）。
- S3 の「×」はいつでも押せて、そのままホームに戻る（確認ダイアログは出さない。答えた分も位置も保存済み）。
- S2 で始めるときに途中のセッションがあれば、確認ダイアログ「新しく始めますか？」「途中の演習（12 / 30問目）は終わりにします。答えた記録は残ります。」（S4 のやり直しと同じ文言）を出す。
- S2 から始めた S3 は、履歴の S2 を置き換えて開く（S3 の「×」・戻るで S2 ではなくホームに戻る）。S8・S12 から始めたときも同じ（どれも `useStartQuiz`）。

### 5.3 各画面の簡単なレイアウト

#### S1 ホーム
```
┌──────────────────────────────────┐
│ ⇄資格   G検定 学習        🔍  ⚙  │ ヘッダー（🔍 は問題の検索。PR 24。資格は D3。PR 35）
├──────────────────────────────────┤
│ ┌──────────────────────────────┐ │
│ │ 続きから                       │ │ ← 一番上。カード全体がボタン
│ │ 機械学習・未回答・シャッフル     │ │
│ │ 12 / 30問目  ▓▓▓▓▓░░░░░░░░    │ │
│ │                  [ 続きから ] │ │
│ └──────────────────────────────┘ │
│ （途中が無いときは今日のメニュー、  │
│   その下に「すぐに解く」:           │
│   全科目・未回答から10問 [始める]） │
│                                    │
│ 今日の復習                          │
│ ┌──────────────────────────────┐ │
│ │ 復習の日が来た問題       4問  › │ │ ← 行ごとに S8 のそのタブ（第3段階）
│ │ 間違いノート            8問  › │ │
│ │ ブックマーク            3問  › │ │
│ └──────────────────────────────┘ │
│ 試験まで 23日・今日の目標 27問（済 5）│（第2段階）
│                                    │
│ 科目                                │
│ ┌──────────────────────────────┐ │
│ │ GK01 人工知能の基礎・歴史・動向  │ │
│ │ 45 / 150問  ▓▓▓░░░░░  正答率 72% │ │
│ └──────────────────────────────┘ │
│ …（6科目。取り込んでいない科目は    │
│   「未取り込み」と［取り込む］）     │
├──────────────────────────────────┤
│ [ 問題を解く ]                      │ 下部に固定
└──────────────────────────────────┘
```
- 教材が1冊も無いときは、続きからの代わりに「まず教材の PDF を取り込みます。解析はこの端末の中だけで行います」と［教材を取り込む］。
- 「続きから」のカードの見出しは始めたときの条件（「全科目・未回答」。3科目以上は「3科目」）。結果の画面からのやり直しなら「間違えた問題をもう一度」「とばした問題」。カード全体が S3 へのリンク。
- 途中の演習が無いときは「すぐに解く」のカード（条件は `quickStartCriteria`。2.5）。［始める］で演習を始めて S3 へ。
- （PR 29）一番上のカードは、途中の演習があれば「続きから」、無ければ今日のメニュー、それも無ければ「すぐに解く」。今日のメニューがある日の「すぐに解く」はその下に置き、ボタンを控えめ（`button--secondary`）にする（復習が残っているのに新しい問題だけを始めないように）。
- カードと科目の一覧は、両方を読み終えてから出す（後からカードが出て一覧が下にずれないように）。
- 科目のカードは「答えた問題 / 取り込んだ問題」（`45 / 150問`）・進み具合の棒・「正答率 72%」。正答率は「回答済みの問題のうち、最新の回答が正解の割合」（`latestAccuracy`。8.2 Q12）で、四捨五入。回答が無ければ「正答率 —」。読めなかった問題がある冊は「⚠ 2問を読めませんでした。設定から取り込み直せます」を添える。
- 取り込んだ科目のカードは全体がリンクで、その科目を選んだ S2（`#/quiz/new?subject=GK02`）を開く（右端に ›）。
- 「今日の復習」（PR 10）は教材が1冊以上あるとき、続きからのカードと科目の一覧のあいだに出す。復習の日が来た問題（PR 15）・間違いノート・ブックマークの数（0問でも出す）。行はそれぞれ S8 の `?tab=due`・`?tab=mistakes`・`?tab=bookmarks` へのリンク。復習の日は「今日」（`useNow`。下の試験までの日数と同じく0時と前面に戻ったときに切り替える）の予定日で数える（`LearningService.dueForReview`。2.4）。
- 試験までの日数と今日の目標（PR 12）は、今日の復習のすぐ下に1枚のカードで出す（教材が1冊以上あるとき。続きからのカード・科目の一覧と一緒に読み込む）。
  - 試験日があれば「試験まで 23日・今日の目標 27問（済 5）」と、済 ÷ 目標の棒。目標に届いたら「（済 27・達成）」と棒を緑に（文字でも示す）。今日の0時の時点で未回答が無ければ「試験まで 23日・未回答の問題はありません」。折り返すときは「試験まで 23日・」の後で折り返す。
  - （PR 26）試験日があり、まだ答えていない問題があれば、その下に1周の見通しの1行（小さめ・薄め。`lapHomeLine`）。「このペースなら 2/20ごろに1周（間に合います）」「このままだと 3/5ごろに1周。1日あと 6問で間に合います」、直近7日に新しく答えていなければ「直近7日は新しい問題を解いていません。試験までに1周するには1日 15問が必要です」（PR 28 で「試験までに」を足した。今日の目標より少ない数になるため。2.4）。試験日が無い・当日・過ぎた後は出さない（今日の目標と重ならないように、詳しくは S12）。
  - 試験日の当日は「今日は試験日です」。過ぎた後は「試験日が過ぎました。設定で試験日を設定し直してください」で、カード全体が S7 へのリンク。
  - 試験日が無ければ「試験日を設定すると、試験までの日数と今日の目標を出します」で、カード全体が S7 へのリンク。
  - 「今日」は端末ローカルの日付（`useNow`）。次の0時（の1秒後）と、アプリが前面に戻ったとき（`visibilitychange`・`pageshow`・`focus`）に取り直し、日付が変わっていれば読み直す（ホームを開いたまま日をまたいでも、翌朝に開き直しても、昨日の分が「済」に残らない）。
- 下部の［問題を解く］は教材が1冊以上あるときだけ出し、前回の条件の S2 を開く。
- （PR 31）［5分だけ解く］（`shortQuizCriteria`）は、今日のメニューのカードがあればその［今日の分を解く］の下、無ければ「すぐに解く」のカードの［始める］の下に、控えめなボタンと説明（「5分だけ解く: 復習を先に出し、5分たったところで終わります。」）で置く。復習の日が来た問題も未回答も無ければ出さない。今日始めた今日のメニューが途中のときは「続きから」だけなので出さない（途中で閉じれば続きから再開できる）。「続きから」のカードは見出し「5分だけ解く」・「3問目・あと約4分」・使った時間の棒。
- （PR 18）今日のメニューのカードは、続きからのカードのすぐ下（途中の演習が無ければ一番上。PR 29）。見出し「今日のメニュー」、「復習 3問＋新しい問題 12問」（0問の側は書かない）、［今日の分を解く］（`todayMenu`・`todayMenuCriteria`。2.4・2.5）。試験日が無い・当日・過ぎた後、どちらも0問、今日始めた今日のメニューが途中（`isTodayMenuStartedOn`）のときは出さない。途中の演習があれば S2 と同じ確認ダイアログを出す。S3 はホームを履歴に残して開く（「すぐに解く」と同じ）。ボタンの名前は「すぐに解く」の［始める］と重ならないように「解く」にした。
- （PR 18）バックアップの知らせは、今日のメニューのすぐ下（教材が1冊以上あり、`BackupService.reminder` が知らせるとき）。「まだバックアップを書き出していません。設定から書き出せます」「前回のバックアップから9日たちました。設定から書き出せます」で、カード全体が S7 へのリンク。書き出すと（設定の変更の通知で）消える。
- （PR 18）「すぐに解く」の条件は `quickStartCriteria`（2.5）。未回答が無くなった後は、復習の日が来た問題 → 学習診断の提案 → シャッフルの順。
- 読み込めない（壊れた）レコードを読み飛ばしていたら、一番上に黄色の知らせを1回出す（3.3）。
- 学習カレンダーのカード（PR 19）は学習診断のカードのすぐ下（教材が1冊以上あるとき）。「学習カレンダー」と「5日連続・今日 12問」「4日連続・今日はまだです」「今日はまだ解いていません」「まだ記録がありません」で S13 へ。
- 学習診断のカード（PR 14）は模試のカードのすぐ下（教材が1冊以上あるとき）。「学習診断」「科目・分野ごとの正答率と、次にやるべき分野」で S12 へ。
- 用語カード（PR 34。`TermsCard`）は学習診断のカードのすぐ下。やさしい解説の用語が1つ以上あるときだけ出す。「用語カード」「やさしい解説に出てきた 45語を見返す」で S15 へ。
- 模試のカード（PR 13）は試験までの日数のカードのすぐ下（教材が1冊以上あるとき）。「模試」「本番と同じ形式で、時間を計って解く（29問・20分から）」で S9 へ。途中の模試があれば「途中の模試があります」「3 / 29問目・締め切り 21:25」で S10 へ。締め切りを過ぎた途中の模試は、読み込んだときに締め切りで終わらせる。

#### D3 資格の切り替え（PR 35）
- S1 の左上の［資格］で開く、下からのシート（`CertificationSheet`）。資格を縦に並べ、行全体がボタン。いまの資格は枠の色と「✓ いまの資格」の文字で示す。「問題・学習の記録・試験日は、資格ごとに分けて残ります。」を添える
- 選ぶとすぐに切り替わり、S1 がその資格のものになる（見出し・`document.title` も。SG は「情報セキュリティ」）。いまの資格を選ぶと閉じるだけ。確認は出さない（何も消えず、すぐ戻せるため）
- SG では、問題が無いときの案内と S6 が追加問題ファイル用の文になり、PDF の欄（S6）・冊の一覧（S7）・出どころ（S2）・「追加」の印を出さない。S7 の試験日とバックアップには資格の名前を出す

#### S2 出題条件
```
┌──────────────────────────────────┐
│ ‹ ホーム      問題を解く            │
├──────────────────────────────────┤
│ 科目   [全科目] [基礎・歴史] [機械学習]│ 複数選べるチップ（短い名前）
│        [DL基礎] [DL応用] [社会実装] … │
│ 出どころ (●すべて) (○教材だけ)       │ 追加問題ファイルがあるときだけ（PR 17）
│        (○追加だけ)                  │
│ 難易度 [基礎] [標準] [応用]          │ 選ばなければすべて
│ 対象   (●すべて) (○未回答だけ)       │
│        (○間違いノート) (○ブックマーク) │
│        (○復習の日が来た問題)          │ 第3段階
│        (○時間がかかった問題)          │ PR 21
│        (○同じ誤りを繰り返した問題)     │ PR 22
│ 順番   (●順番どおり) (○シャッフル)   │
│ 問題数 [10] [20] [30] [すべて]       │
│                                    │
│ 該当 128問（このうち 10問を出します） │ 条件を変えるたびに数え直す
├──────────────────────────────────┤
│ [ 10問で始める ]                     │ 0問なら押せない
└──────────────────────────────────┘
```
- 前回選んだ条件を覚えておき、次に開いたときの初期値にする（設定の `lastCriteria`。3.5）。［n問で始める］を押したときに覚える。初めては全科目・すべて・順番どおり・10問。
- 科目のカードから開いたとき（`?subject=GK02`）は、科目だけその科目にする（ほかは前回の条件）。取り込んでいない科目は押せないチップ（破線）にし、前回の条件にあっても外す（外して空になれば全科目）。
- 科目は「全科目」のチップ（選んでいない＝すべて）と6科目のチップ（`aria-pressed` のボタン）。難易度も複数選べるチップ。対象・順番・問題数は1つを選ぶチップ（ラジオボタン）。選んだチップは色だけでなく ✓ でも示す。
- 問題数の選択肢は `QUESTION_COUNT_OPTIONS`（`src/config/quiz.ts`。10・20・30・すべて）。
- 対象は「すべて」「未回答だけ」「間違いノート」「ブックマーク」（PR 10）「復習の日が来た問題」（PR 15。今日は開いたときの端末ローカルの日付）「時間がかかった問題」（PR 21。「続きから」では「時間がかかった」）「同じ誤りを繰り返した問題」（PR 22。「続きから」では「同じ誤り」）。「続きから」のカードの見出しでは「全科目・間違いノート」「全科目・復習の日」のように出す（`criteriaText`）。
- 「該当 n問」は `QuizService.countMatching`（問題数は数えない）。出す数が該当より少なければ「（このうち 10問を出します）」、そうでなければ「（すべて出します）」。0問なら「条件に合う問題がありません。条件を変えてください」を添え、［始める］は押せない。
- 出どころ（PR 17。4.8）は追加問題ファイルを1つ以上取り込んだときだけ、科目の次に出す（すべて・教材だけ・追加だけ）。無いときは前回の条件にあっても「すべて」にする。「続きから」のカードの見出しでは「全科目・追加だけ・未回答」のように出す。科目のチップの「未取り込み」は教材の冊だけで決める（追加した問題の科目は見ない）。
- 教材が1冊も無いときは、ホームと同じ取り込みの案内を出す（追加問題ファイルだけでは演習を始めない。追加した問題は教材の問題に足して使うもののため）。

#### S3 演習（答える前）
```
┌──────────────────────────────────┐
│ ×     12 / 30                     ☆ │ 進み具合は細い棒でも出す
│ GK02・架空の大分類A・標準              │ 小さく
├──────────────────────────────────┤
│ 問題文（大きめの文字・広めの行間）      │
│ ……………………………………………………          │
│                                    │
│ ┌──────────────────────────────┐ │
│ │ ア  選択肢の文……（複数行可）     │ │ 行全体がボタン（高さ 56pt 以上）
│ └──────────────────────────────┘ │
│ ┌ イ ……………………… ┐                 │ 選択肢のあいだは 12pt 以上あける
│ ┌ ウ ……………………… ┐                 │ （誤タップを防ぐ）
│ ┌ エ ……………………… ┐                 │
├──────────────────────────────────┤
│ [ 自信なし ] [     とばす     ]       │ 下部に固定（答える前）
└──────────────────────────────────┘
```
- ヘッダーの「×」（読み上げでは「演習を中断してホームへ」）は履歴を1つ戻る（直接開いたときはホームへ）。見出しは「12 / 30」。
- 右上の ☆（`BookmarkButton`。PR 10）はいまの問題のブックマーク。答える前でも後でも押せ、押すたびに付ける・外す。付いているときは塗りつぶした黄色の星（色だけでなく形と `aria-pressed` でも示す。読み上げは「ブックマーク」）。押した値をすぐに見せ、保存の通知で読み直す。保存に失敗したら元に戻し、読み上げの名前を「ブックマーク（保存できませんでした）」にする。問題が変わるたびに作り直す（前の問題の印を出さない）。今の問題が見つからないときは出さない。
- 今の問題が見つからない（教材を削除した科目の問題）ときは「この問題は見つかりません（教材を削除した科目の問題です）。とばして次へ進めます。」と［とばす］。途中の演習が無いのに開いたら「途中の演習はありません。」と［ホームへ］。
- （PR 20）下のバーの左の［自信なし］（`UnsureButton`）は押すたびに付ける・外す（`aria-pressed`。付いているときは ✓ と黄色の地で示す。色だけにしない）。答える前に押したら、答えたときに回答と一緒に印を保存する（`QuizService.answer(…, unsure)`）。答えた後も押せ、押すたびに印を保存する（`LearningService.setUnsure`。押した値をすぐに見せ、保存の通知で読み直す。保存に失敗したら元に戻し、問題の下にエラーを出す）。次の問題では付いていない（問題ごとに作り直す）。今の問題が見つからないときは出さない。模試（S10）には出さない。
- 問題ごとに選択肢のボタンを作り直す（前の問題のボタンを次の問題に使い回さない。続けて押したときに前の問題のつもりで次の問題に答えないように）。保存に失敗したら、その問題の下にエラーを出し、もう一度押せる。

#### S3 演習（答えた後。同じ画面のまま）
```
├──────────────────────────────────┤
│ ┌ ア ✗ あなたの回答 ……… ┐  赤い枠＋✗＋文字 │
│ ┌ イ ……………………… ┐                     │
│ ┌ ウ ○ 正解 ………………… ┐  緑の枠＋○＋文字 │
│ ┌ エ ……………………… ┐                     │
│ ┌──────────────────────────────┐ │
│ │ ✗ 不正解　　正解は ウ            │ │ 色だけでなく記号と文字でも
│ └──────────────────────────────┘ │
│ ┏ やさしい解説 ……………………………… ┓ │ ⓪ 取り込んであるときだけ（PR 27。4.9）
│ ┃ ひとことポイント／用語 ……      ┃ │
│ ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛ │
│ ア（あなたの回答）の解説 ……          │ ① 選んだ肢
│ ウ（正解）の解説 ……                  │ ② 正解の肢（正解したら①だけ）
│ 総合解説 ……                          │ ③ そのまま下に続けて読める
│ イの解説 …… / エの解説 ……             │ ④ 残りの肢
│ 対象：架空のシラバス 2099年版（小さく）  │
├──────────────────────────────────┤
│ [ 自信なし ] [      次へ      ]       │ 下部に固定。解説を読み終えなくても押せる
└──────────────────────────────────┘
```
- タップした瞬間に採点し、選択肢は答えたあと押せなくする（変えられるのは、下の取り消しだけ）。結果の行が見えるように少しだけ自動で送る（`prefers-reduced-motion` なら即座に）。読み上げでは結果の行にフォーカスを移し、「不正解。正解はウ」と読ませる。
- 解説の順（①〜④）はドメインの `explanationsInReadingOrder` で決める（8.2 Q5）。見出しは表示の記号で「ア（あなたの回答）の解説」「ウ（正解）の解説」（正解したときも「（正解）」）「総合解説」「イの解説」。シャッフルしているときは見出しにも「（教材ではイ）」を添える。
- 正解の肢は緑の実線の枠＋「○ 正解」、選んだ誤りの肢は赤の破線の枠＋「✗ あなたの回答」（色の見分けにくい人にも線の形と文字で分かるように）。
- 選択肢をシャッフルしているとき（表示の順が教材と違うとき）は、答えた後に各肢へ「教材ではイ」を小さく添える（総合解説が教材の記号で肢を指していても追えるように。8.2 Q4）。
- 最後の問題では［次へ］の代わりに［結果を見る］。
- 追加した問題（PR 17。4.8）は、問題の上の小さな行の先頭に枠付きの「追加」の印を出し（`QuestionMeta`。S5・S10・S11 も同じ）、解説の最後（「対象：」の行の位置）に「もとにした箇所: 架空の教科書 第2章 2.3（p.45）」を小さく出す（`ExplanationList` の `reference`）。
- （PR 32）間違えたときは、結果の行の下に［押し間違えたので答え直す］を控えめに出す（`QuizService.retract`）。押すと答える前に戻り、選択肢へフォーカスを移す。取り消した回答は記録に数えない。次へ進んだ後は取り消せない。正解したときは出さない（たまたま当たったときは［自信なし］で復習に入れられる）。答え直したときの所要時間は、最初に選ぶまでの時間にする（解説を見ていた時間を入れない。開き直した後は表示し直した時点から）。模試は終わるまで選び直せるので付けない。
- （PR 22）間違えたとき、前にも同じ肢（教材の記号で数える）を選んで間違えていれば、結果の行の下に「! 前にもこの肢（イ）を選んで間違えています（2回目）。思い込みがないか、解説を確かめてください。」を出す（記号は表示の記号。`RepeatedChoiceNote`。回数は今回の回答を含む `wrongCountOf`）。間違いノートにあるかどうかは見ない（答えた直後に気づけるように）。
- （PR 27）やさしい解説（4.9）が取り込んであり、正答の記号が問題と同じなら、解説の一番上（①の前）に枠で囲んで出す（`EasyExplanationView`。見出し「やさしい解説」は解説の見出しと同じ段。本文 → 「ひとことポイント」 → 用語の一覧（`dl`））。S5・S11 も同じ（`ExplanationList` の中で `useEasyExplanation` が探す）。読み込めなくても教材の解説はいつもどおり出す。
- 所要時間は問題を表示してから選ぶまで。アプリが裏に回っていた時間は除く（`useElapsed`。`visibilitychange` で止める）。再開したときは、表示し直した時点から数える。

- （PR 31）「5分だけ解く」の間は、見出しを「3問目・あと約4分」、棒を使った時間にする（用意した問題の数は出さない）。残りの時間は分に切り上げ、答える・次へのたびに変える（秒読みはしない。急がせないため）。時間が来たら「3問目・時間になりました」で、［次へ］が［結果を見る］になる。解説を読んでいる間に時間が来たときは［次へ］のまま結果へ移る。

#### S4 演習の結果
```
│ 30問中 24問 正解（80%）                │
│ とばした 2問                           │
│ [ とばした2問を解く ]                   │ 間違いととばしたが両方あるときだけ
│ ┌ ○ GK02-0003 架空の大分類A・標準  正解 ┐ │ タップで S5
│ ┌ ✗ GK02-0017 …              不正解 ┐ │
│ ┌ − GK02-0021 …              とばした ┐ │
│ …                                     │
├──────────────────────────────────┤
│ [ ホームへ ] [ 間違えた4問をもう一度 ]    │ 主な操作は右で幅を多めに
```
- （PR 31）「5分だけ解く」が時間で終わったら「5分たちました。おつかれさまでした」を添える。やり直しは時間で区切らない。
- 一覧の行には問題 ID・分類・難易度だけを出す（問題文の頭は出さない。画面が詰まるため）。記号と文字は ○ 正解・✗ 不正解・− とばした・・ 未回答（途中で終わった演習）。見つからない問題は「見つかりません（教材を削除した科目）」。
- 下の右のボタンは、間違いがあれば［間違えた n問をもう一度］、無くてとばしたがあれば［とばした n問を解く］、どちらも無ければ［ホームへ］だけ。やり直しは `QuizService.retry`（2.8）で、元の順のまま出す。
- ほかに途中の演習があるとき（結果の画面を履歴から開き直したときなど）だけ、確認ダイアログ「途中の演習（12 / 30問目）は終わりにします。答えた記録は残ります。」を出す。
- 途中で終わった演習の結果を開いたときは「途中の演習です（12 / 30問目）」を添える。

#### S5 問題の詳細
```
│ ‹ 戻る          GK02-0003              │
│ GK02・架空の大分類A・標準                │
│ 問題文 ……                              │
│ ┌ ア ……………… ┐                         │ 教材の順（シャッフルしない）
│ ┌ イ ○ 正解 ……… ┐                       │
│ ┌ ウ ……………… ┐ / ┌ エ ……… ┐            │
│ イ（正解）の解説 …… / 総合解説 …… / アの解説 …│
│ 対象：……                              │
│ あなたの回答                             │
│ ┌ 12/16 21:03  ✗ 不正解  アを選択・41秒 ┐ │ 新しい順
```
- 読むだけ（押せる選択肢は無い）。選択肢と記号は教材のまま（演習でシャッフルしていても、履歴の「アを選択」は教材の記号）。「自信なし」の印を付けた回答は「○ 正解（自信なし）」のように結果に添える（PR 20）。
- 解説は正解の肢 → 総合解説 → 残りの肢の順（`explanationsInReadingOrder` に正解の肢を「選んだ肢」として渡す。見出しは「イ（正解）の解説」）。
- （PR 22）同じ誤りを繰り返した問題（`hasRepeatedMistake`）は、履歴の上に「! 同じ誤り: イを2回選んで間違えています」（教材の記号。複数あれば「・」でつなぐ）。
- 回答が無ければ「まだ答えていません。」。［戻る］は履歴を1つ戻る（直接開いたときはホームへ）。
- 右上に S3 と同じ ☆（PR 10）。
- （PR 25）解説の下（「あなたの回答」の上）に「同じ小分類」: 「この問題の小分類「…」には 4問あります（この問題を含む）。番号の順にまとめて解けます。」と［同じ小分類の4問を解く］（`minorCategoryCriteria`。数は `QuizService.countMatching`）。同じ小分類がこの問題だけなら出さない。途中の演習があれば確認ダイアログ。始めたら S5 を置き換えて S3 を開く（`useStartQuiz`）。

#### S8 復習（復習の日・間違いノート・ブックマーク。PR 10・PR 15）
```
┌──────────────────────────────────┐
│ ‹ ホーム          復習              │
├──────────────────────────────────┤
│ ┌──────────┬──────────┬──────────┐ │
│ │ 復習の日  │■間違いノート■│ ブックマーク │ │ 3つのタブ（下に数）
│ │   4問    │   8問    │   3問    │ │
│ └──────────┴──────────┴──────────┘ │
│ 「自信なし」で答えた正解も…外れます。 │ 外れる決まり（ブックマークには無し）
│ 科目 (✓全科目 8) (基礎・歴史 2) (機械学習 6)│ 2科目以上にあるときだけ
│ ┌ GK02-0017               連続正解 1 / 2 ┐ │ タップで S5
│ │ 架空の大分類A・標準                    │ │
│ ┌ GK02-0042               連続正解 0 / 2 ┐ │
├──────────────────────────────────┤
│ [ 8問を解く ]                        │ 一覧が空なら出さない
└──────────────────────────────────┘
```
- タブ（`?tab=due|mistakes|bookmarks`）と科目（`&subject=GK02`）は URL に入れる。問題の詳細から戻ったときに同じ表示に戻る。切り替えは履歴を増やさない（置き換え）。知らないタブ・タブが無いときは間違いノート、その一覧に無い科目は全科目として扱う。
- タブは幅いっぱいの3つの切り替え（ラジオボタン。`SegmentedControl`。並びはホームの「今日の復習」の行と同じ）。選んだタブは色だけでなく下線でも示す。押した瞬間に切り替える（`flushSync`）。3つが同じ幅で、標準の文字の大きさでは iPhone の幅で折り返さない。文字が大きいときは「間違い／ノート」「ブック／マーク」の区切りでだけ折り返す（`<wbr>` と `word-break: keep-all`。読み上げの名前は変わらない）。
- 一覧は科目 → 番号の順（`LearningRecords.notebook`・`dueForReview`）。行には問題 ID・分類・難易度だけを出す（問題文は出さない。S4 と同じ）。右には、復習の日は予定日（「予定日 今日」「予定日 2日前」）、間違いノートは「連続正解 1 / 2」、ブックマークは最後の回答（「○ 正解」「✗ 不正解」「未回答」。○✗ は S4 と同じ色）。
- （PR 22）間違いノートのタブでは、同じ誤りを繰り返した問題の行に枠付きの「同じ誤り」の印を出す（分類の行の下）。
- 間違いノートのタブの一覧の上は「「自信なし」で答えた正解も、間違えたときと同じに扱います。「自信なし」を付けずに2回続けて正解すると外れます。」（PR 20）。
- 復習の日のタブ（PR 15）は、予定日が今日以前の問題（2.4）。一覧の上に「間違えた問題は翌日に復習の日が来ます。予定日以降に正解するたびに 3・7・14・30日後へ延び、最後まで正解すると外れます。」（間隔は `REVIEW_INTERVALS_DAYS` から作る）、「「自信なし」で答えた正解も、間違えたときと同じに扱います。」（PR 20）に続けて「一度も間違えていない問題も、初めて正解した日の21日後に1回だけ確認します。」「試験日を設定していれば、間違えたことのある問題を試験の直前10日にもう一度解けるよう、予定日を分けて早めます。」（PR 28。日数は設定の定数から作る。2.4）。「今日」は `useNow`（ホームと同じく0時と前面に戻ったときに切り替える）。
- ［n問を解く］は、表示している一覧（タブと科目で絞ったもの）を順番どおりにすべて出す演習を始める（条件は `{ subjects: 絞った科目, status: 'due' | 'mistakes' | 'bookmarked', order: 'sequential', limit: null }`。前回の条件 `lastCriteria` は変えない）。途中の演習があれば S2 と同じ確認ダイアログを出す。S2 と同じく、S3 は履歴のこの画面を置き換えて開く。
- 空のとき: 復習の日は「今日復習する問題はありません」と上の決まり、間違いノートは「間違いノートは空です」「間違えた問題がここに入ります。」と上の決まり（PR 20）、ブックマークは「ブックマークはありません」「演習や問題の詳細で ☆ を押すと、ここに入ります。」。

#### S6 教材の取り込み
```
│ ‹ 戻る       教材の取り込み           │
│ 教材の PDF を選んでください（複数可）。  │
│ 解析はこの端末の中だけで行い、教材は     │
│ どこにも送りません。                    │
│ [ PDF を選ぶ ]                          │
│ 追加問題ファイル（.gkq.json）・やさしい解説ファイル（.gke.json）も、ここで取り込めます。│ 小さく（PR 17・27）
│ [ 追加問題・やさしい解説のファイルを選ぶ ] │
│ 解析中 2 / 6冊　34 / 77ページ ▓▓▓░░     │
│ ┌ ✓ GK01 人工知能の基礎…  150問中150問 ┐ │
│ ┌ ⚠ GK02 機械学習・数理統計 150問中148問 ┐ │
│ │   0042 肢ごとの解説がア〜エの4つ…    │ │
│ │   0107 正答と【正】の肢が違います     │ │
│ │   参考: 難易度の内訳が「基礎45…」と違う │ │
│ └────────────────────────────┘ │
│ ┌ ？ 科目が分かりませんでした [科目を選ぶ ▼]┐ │
│ ┌ ✓ T1 架空の教科書 第1〜3章  12問中12問 ┐ │ 追加問題ファイル（PR 17）
│ ┌ ✓ やさしい解説 GK01 0001〜0020 20件中20件┐ │ やさしい解説ファイル（PR 27）
├──────────────────────────────────┤
│ [ 保存する（2冊・追加1件・310問）]       │
```
- 追加問題ファイル（PR 17。4.8）は冊と同じ一覧に、同じ形のカードで出す（見出しは「T1 名前」。記号か名前が読めなければファイル名）。下の行は「追加問題ファイル・ファイル名」。結果は「12問中12問（全問読めました）」「（読めなかったn問は保存しません）」か「保存できません」と、理由・読めなかった問題（ID か「n問目」と、項目の名前・種類だけ。問題文は出さない）。
- 保存のボタンと、保存した後のホームの知らせは「2冊・追加1件・310問」（冊が無ければ「追加1件・12問」）。保存できるものが無ければ「保存できる教材がありません」。
- やさしい解説ファイル（PR 27。4.9）も同じ一覧に同じ形のカードで出す（見出しは名前、下の行は「やさしい解説ファイル・ファイル名」、結果は「20件中20件（全件読めました）」、問題点は問題 ID か「n件目」と項目の名前・種類だけ）。保存の数の最後に「やさしい解説20問ぶん」（同じ問題は1つと数える。問題の冊・ファイルが無ければ「やさしい解説20問ぶん」だけ）。問題を先に保存し、やさしい解説を後に保存する。

#### S7 設定
```
│ 演習      選択肢をシャッフル        [on] │
│ 表示      文字の大きさ  (標準)(大)(特大) │
│ 試験日    [ 2027/03/01 ]  [消す]（第2段階）│
│ 教材データ                              │
│   GK01 150問 12/16 取り込み   [削除]      │
│   追加問題（PR 17）                       │
│   T1 架空の教科書 第1〜3章                 │
│      12問・12/17 取り込み     [削除]      │
│   次に作るファイルの記号: T2               │
│   やさしい解説（PR 27）                     │
│   やさしい解説 20問ぶん       [削除]      │
│   …   [ 教材を取り込む ]                 │
│ バックアップ                            │
│   学習の記録と設定を1つのファイルに…      │
│   前回の書き出し: 2026/12/17 21:05（PR 18）│
│   [ 書き出す ]  [ 読み込む ]              │
│ この端末の保存  消されにくい設定: 有効     │
│   ホーム画面に追加して使ってください       │
│ 版  abc1234                              │
```
- 追加問題（PR 17。4.8）: 教材の冊の一覧の下に小見出し「追加問題」と、取り込んだ追加問題ファイルの一覧（「T1 名前」・問題数・取り込んだ日）と［削除］。無ければ「取り込んだ追加問題ファイルはありません。」。その下に「次に作るファイルの記号: T2」（利用者が Claude に伝える）。削除は確認ダイアログ「T1 の追加問題を削除しますか？」「取り込んだ追加問題を、この端末から削除します。回答の記録は残り、同じファイルを取り込み直せばまた結びつきます。」［削除する］。
- やさしい解説（PR 27。4.9）: 追加問題の下に小見出し「やさしい解説」と「やさしい解説 20問ぶん」と［削除］（すべて消す）。無ければ「取り込んだやさしい解説はありません」。削除は確認ダイアログ「やさしい解説をすべて削除しますか？」「取り込んだやさしい解説を、この端末から削除します。教材の問題と回答の記録は残ります。ファイルを取り込み直せばまた出ます。」［削除する］。
- 選択肢のシャッフルはスイッチ（`role="switch"`）。変えると次に始める演習から（途中の演習の並びは始めたときに決めたまま。8.2 Q4）。
- 文字の大きさは1つを選ぶチップ（標準・大・特大）。選ぶとすぐに変わる（`html` の `data-font-size`。起動したときは最初の描画の前に反映する）。
- 試験日（PR 12）: 日付の入力欄（`<input type="date">`。iPhone ではカレンダーで選ぶ）と、試験日があるときの［消す］。選んだらすぐに保存する。今日より前の日付は選べない（`min`。保存済みの過ぎた日付はそのまま出す）。説明「ホームに、試験までの日数と今日の目標（新しく解く問題の数）を出します。試験の直前10日は復習に使えるよう、新しい問題を早めに解き終える配分にします。」（PR 28）（未設定のときは先頭に「未設定です。欄をタップして日付を選ぶと、」）。G検定の日程はアプリに持たない（8.2）。
- バックアップ（PR 11）: 説明「学習の記録（回答・ブックマーク）と設定を1つのファイルに保存します。教材の問題は入りません。機種変更のときは、新しい端末で教材を取り込み、このファイルを読み込んでください。」と［書き出す］［読み込む］（横に並べて同じ幅）。
  - 説明の下に「前回の書き出し: 2026/12/17 21:05」（まだなら「前回の書き出し: まだありません」。PR 18）。書き出したファイルを渡せたら（共有シートを閉じたときを除く）`BackupService.recordExported` で残し、すぐに変わる。
  - ［書き出す］は共有シート（iPhone では「“ファイル”に保存」）、使えなければダウンロード。書き出したら「「g-kentei-study-backup-20261217-2105.json」を書き出しました（回答 120件・ブックマーク 5件）」。共有シートを閉じたときは何も出さない。
  - ［読み込む］はファイルを選ぶ（種類で絞らない。iOS で JSON が選べなくなるため）。選んだらまず中身を確かめ（`inspect`）、読めなければ確認を出さずに理由（3.7）を赤い文字で出す。読めたら確認ダイアログ「バックアップを読み込みますか？」（書き出した日時と中身の数。［読み込む］は赤）。読み込んだら「バックアップを読み込みました（回答 120件・ブックマーク 5件）」。

#### S9 模試の準備（第3段階）
```
│ ‹ ホーム        模試                     │
│ ┌ 途中の模試 ─────────────────────┐ │ ← 途中があるとき。カード全体が S10
│ │ 29問・20分  3 / 29問目・締め切り 21:25 │ │
│ └──────────────────────────────┘ │
│ 長さ [29問 20分][58問 40分][145問 100分] │
│ ・本番（145問・100分）と同じく1問あたり約41秒 │
│ ・6科目から均等に、教材の PDF の問題だけで  │
│ ・時間は止まりません（閉じても進みます）    │
│ ・選ぶだけで、正解と解説は終わってから      │
│ 得点の推移                               │ PR 23。終わった模試があるときだけ
│ ┌──────────────────────────────┐ │
│ │ 最新 69%（20 / 29問）              │ │
│ │ 前回より 6ポイント上がりました       │ │
│ │ 100% ┼─────────────────────      │ │ 正答率の折れ線（古い順）。最新の点に %
│ │  50% ┼────●────■──────◆ 69%      │ │ 点の形で長さ（● 29問 ■ 58問 ◆ 145問）
│ │   0% ┼─────────────────────      │ │
│ │      12/3               12/17     │ │
│ │ ● 29問  ■ 58問  ◆ 145問           │ │ 2つ以上の長さがあるときだけ
│ │ 科目ごと（直近5回）                  │ │
│ │ GK05 社会実装 (弱い科目) 9 / 25問（36%）│ │ 正答率の低い順
│ │ ▓▓▓░░░░░░                         │ │
│ │ GK02 機械学習       18 / 25問（72%）│ │
│ └──────────────────────────────┘ │
│ これまでの結果                           │
│ 12/17 21:05  29問・20分   20 / 29問（69%）›│
├──────────────────────────────────┤
│ [ 29問・20分で始める ]                    │
```
- 長さは画面の中のタブ（`SegmentedControl`）。既定は 29問・20分（`DEFAULT_MOCK_EXAM_PRESET`）。
- 取り込んでいない科目があれば「取り込んだ 2科目（GK02・GK05）だけから出します。」、出せる問題が足りなければ「出せる問題が 10問なので、10問で出します（時間は 20分のまま）。」を黄色の文字で添える。出せる問題が1問も無ければ［教材を取り込む］の案内だけ。
- 途中の模試があるときに始めると確認ダイアログ「新しく始めますか？」「途中の模試（3 / 29問目・締め切り 21:25）は終了して採点します。選んだ答えは記録に残ります。」。
- 始めたら S9 を置き換えて S10 を開く（S10 の×・戻るでホームへ）。
- 開いたとき（`active()`）に締め切りを過ぎた途中の模試があれば、締め切りで終わらせて「これまでの結果」に入れる。ホームの模試のカードも同じ。
- （PR 23）「得点の推移」は「これまでの結果」の上（終わった模試が1回以上あるときだけ。`MockExamService.trend`）。
  - 一番上に「最新 69%（20 / 29問）」と、2回以上なら前回との差（「前回より 6ポイント上がりました」「…下がりました」「前回と同じです」。表示の % どうしの差）。
  - グラフ（`MockExamTrendChart`。SVG）は2回以上のときだけ。1回なら「2回以上解くと、正答率の推移をグラフで出します。」。縦は 0〜100%（0・50・100% の薄い線）、横は回（等間隔。日付は最初と最後だけ）。1本の線（アクセントの色・2px）に、長さを点の形で示す（● 29問・■ 58問・◆ 145問。2つ以上の長さがあれば下に見本）。数は最新の点だけに添える。読み上げはグラフ全体を1つの文で「模試の正答率の推移（古い順）: 12/10 55%（29問）、…」（`role="img"`）。1回ずつの数は「これまでの結果」で読めるので、点を押したときの吹き出しは付けない。
  - 「科目ごと（直近5回）」は直近の回を合わせた科目ごとの得点と棒（S11 の科目ごとと同じ形）を正答率の低い順に。一番低い科目に枠付きの「弱い科目」の印（`weakest`。全部同じなら付けない）。

#### S10 模試（第3段階）
```
│ ×            12 / 58          残り 38:12 │ 残り5分から「残りわずか」と色・枠
│ ▓▓▓▓░░░░░░（答えた数）                    │
│ GK02・大分類・標準                         │
│ 問題文 ……                              │
│ ア／イ／ウ／エ（選ぶだけ。正誤は出さない）  │ 選んだ肢は ✓「選んだ答え」と太い枠
│ [ ⚑ 見直す ]                              │
├──────────────────────────────────┤
│ [‹ 前] [ 問題一覧 ] [次 ›]               │
│ [ 終了して採点 ]（確認ダイアログ）         │
```
- 選ぶだけで採点しない。選び直せる（外すことはできない）。選んだ肢は `aria-pressed`。
- 残り時間は `role="timer"`（自動では読み上げない）。1秒ごとと、アプリが前面に戻ったときに取り直す（`useRemainingMs`）。時計は止めない。
- 残り時間が 0 になったら（開き直したときに過ぎていたら）その場で締め切りの時刻で終わらせて S11 へ（確認は出さない）。
- ［終了して採点］の確認ダイアログ「終了して採点しますか？」「未回答が 3問、見直すの印が 2問あります。終了すると採点して、正解と解説を出します（未回答は不正解として数えます）。」［採点する］。
- 問題ごとの表示時間は演習と同じく画面で測り（裏に回っていた時間は除く）、移る・終えるときに足す。回答の所要時間になる。
- ×はいつでもホームへ（選んだ答え・位置は保存済み。時間は進む）。ホームの模試のカードは「途中の模試があります」「12 / 58問目・締め切り 21:25」で、押すと S10。

#### D2 問題の一覧（第3段階。S10 の上の下からのシート）
- 「答えた 12問・未回答 46問・見直す 2問」と、番号の格子（48pt 以上）。答えた番号は ✓ と塗り、見直すは ⚑ と黄色の枠、未回答は点線の枠、いまの問題は太い外枠（色だけで示さない）。読み上げは「12問目・答えた・見直す」。番号を押すとその問題へ移って閉じる。

#### S11 模試の結果（第3段階）
```
│ ‹ 模試        模試の結果                 │
│ 12/17 21:05・29問・20分                   │
│ 29問中 20問 正解（69%）                   │
│ 不正解 6問・未回答 3問                     │
│ 使った時間 18分05秒（制限 20分）           │ 時間切れなら「時間切れ（制限 20分）」
│ 科目ごと  GK01 基礎・歴史  4 / 5問（80%）▓▓▓░ │
│ 問題ごと [すべて 29問][間違い・未回答 9問]  │
│ ○ 1. GK01-0012  大分類・標準       正解 ▸ │ ← 開くと問題・正解・解説
│ ✗ 2. GK01-0140 ⚑ 見直す            不正解 ▸│
├──────────────────────────────────┤
│ [ ホームへ ]  [ 模試へ ]                  │
```
- 得点は終わったときの採点の結果（`outcomes`）から出す。科目ごとは出した科目だけ。
- 問題ごとの行は `<details>`。開いたときだけ中身（問題文・選択肢に「○ 正解」「✗ あなたの回答」・採点の結果・解説・問題の詳細へのリンク）を描く（145問をまとめて描かない）。選択肢の記号は模試で出した順（シャッフルした記号）。解説の並びは演習と同じ。未回答は「− 未回答 正解は ウ」と、正解の肢の解説から。
- S10 から開いたときの「‹ 模試」は S9 に置き換え（S9 の「‹ ホーム」でホームへ）、S9 の結果の一覧から開いたときは履歴を戻る。

#### S12 学習診断（第3段階。PR 14）
```
┌──────────────────────────────────┐
│ ‹ ホーム      学習診断              │
├──────────────────────────────────┤
│ 次にやるべき分野                    │
│ ┌──────────────────────────────┐ │
│ │ ① GK03 DL基礎                  │ │
│ │   架空の大分類B         [ 解く ] │ │
│ │   正答率 48%（回答済み 25問）    │ │
│ └──────────────────────────────┘ │
│ ┌ ② GK05 社会実装・架空の大分類C   ┐ │
│ │   未回答 22問          [ 解く ] │ │
│ └──────────────────────────────┘ │
│ 1周の見通し                         │ PR 26
│ ┌──────────────────────────────┐ │
│ │ 1周まで あと 143問              │ │
│ │ ▓░░░░░░░░░                      │ │
│ │ 取り込んだ 150問のうち 7問に答えました。│
│ │ 直近7日（今日を除く）のペースは… │ │
│ │ 試験日（12/20）の前日までに1周するには、│
│ │ 1日 16問（いまより 15問多く）が必要です。│
│ └──────────────────────────────┘ │
│ 実力の目安                          │ PR 30
│ ┌──────────────────────────────┐ │
│ │ 初めて解いたときの正答率 64%      │ │
│ │ 29 / 45問 正解。最新の回答での正答率は 72%です。│
│ │ 週ごと                          │ │
│ │ 12/6〜12/12  ▓▓▓▓▓░░░    58%    │ │
│ │ 12/13〜12/19 ▓▓▓▓▓▓░░    71%    │ │
│ │ 科目ごと                        │ │
│ │ GK01 基礎・歴史 ▓▓▓▓▓░░  64%    │ │
│ └──────────────────────────────┘ │
│ 解くペース                          │ PR 21
│ ┌──────────────────────────────┐ │
│ │ 1問あたり 平均 52秒              │ │
│ │ 本番のペース（約41秒）より 11秒遅いです。│
│ │ 時間がかかった問題 4問           │ │
│ │ 正解したけれど、…60秒より長く…    │ │
│ │                    [ 4問を解く ] │ │
│ └──────────────────────────────┘ │
│ 同じ誤りの繰り返し                   │ PR 22
│ ┌──────────────────────────────┐ │
│ │ 同じ誤りを繰り返した問題 2問      │ │
│ │ 間違いノートにある問題のうち、…   │ │
│ │                    [ 2問を解く ] │ │
│ └──────────────────────────────┘ │
│ 科目ごと（開くと大分類ごと）         │
│ ┌ GK01 人工知能の基礎・…   72%  › ┐ │
│ │ ▓▓▓▓▓▓▓░░░                      │ │
│ │ 回答済み 45 / 150問・すべての回答では 65%・平均 52秒 │
│ └──────────────────────────────┘ │
│ 難易度ごと                          │
│ │ 基礎 85% ▓▓▓▓ / 標準 70% / 応用 51% │
│ 正答率は、答えた問題のうち最新の回答が │
│ 正解だった割合です。…               │
└──────────────────────────────────┘
```
- 「次にやるべき分野」は `recommend` の上位3つ（2.4）。行ごとに科目（コードと短い名前）・大分類の名前・理由と［解く］。［解く］はその分野の条件で演習を始める（途中の演習があれば「新しく始めますか？」。S2・S8 と同じ `useStartQuiz`）。理由の「正答率 48%」と「（回答済み 25問）」は、かたまりの途中で折り返さない。
- まだ1問も答えていなければ「まだ回答がありません。未回答の多い分野から出します。」を添える。理由の「初回の正答率 40%」「（今は 80%）」「未回答 12問」も同じ（PR 33）。提案が無ければ（未回答・間違いノートが無く、どの分野も正答率が7割以上）「いまは提案がありません。…」。
- 「科目ごと」は取り込んだ科目だけ。行は `<details>` で、開くと大分類ごとの行（名前・正答率・棒・回答済み）が出る。棒は正答率（最新の回答が正解 ÷ 回答済み）。答えていなければ「—」と空の棒。
- 「難易度ごと」は基礎・標準・応用（問題があるものだけ）を同じ行の形で。
- 正答率は四捨五入。行の下に「回答済み 45 / 150問・すべての回答では 65%・平均 52秒」（平均は PR 21。答えていなければ回答済みだけ）。
- （PR 26）「1周の見通し」は「次にやるべき分野」の下（問題があるとき）。見出し「1周まで あと n問」（すべて答えたら「1周しました」）と、答えた数 ÷ 取り込んだ数の棒。その下に、答えた数・直近7日（今日を除く）のペースと1周する日のころ（ペースが 0 なら見込みを出せないこと）・試験日との比べ（間に合う／「1日 n問（いまより m問多く）が必要です」。間に合わない行は太字）。試験日が無ければ「試験日を設定すると、試験日に間に合うかも出します。」（`lapStatsText`）。
- （PR 30）「実力の目安」は「1周の見通し」の下（`firstAttempts`。2.4）。初めて解いたときの正答率と正解の数、比べるための最新の回答での正答率、見方の説明（解き直しても変わらない・問題が少ないと大きく動く）。その下に週ごと（「12/6〜12/12」。古い順）と科目ごとの行（名前・割合・棒・「29 / 45問 正解」）。割合が揺れて見えても判断できるよう、数を必ず添える。答えていなければ「まだ回答がありません。…」だけ。
- （PR 21）「解くペース」は「実力の目安」の下。全体の1問あたりの平均（`elapsedText`。「52秒」「1分05秒」）と、本番のペース（`EXAM_PACE_MS`＝100分 ÷ 145問。約41秒）との比べ（秒にそろえて「より 11秒遅いです」か「以内です」）。その下に「時間がかかった問題 n問」と決まりの説明、1問以上あれば［n問を解く］（`slowQuestionsCriteria`。途中の演習があれば確認ダイアログ）。答えていなければ「まだ回答がありません。…」だけ。一番下に正答率の数え方の説明。
- （PR 22）「同じ誤りの繰り返し」は「解くペース」の下。「同じ誤りを繰り返した問題 n問」と決まりの説明（「間違いノートにある問題のうち、同じ誤りの肢を2回以上選んだ問題です。…間違いノートを卒業すると外れます。」）、1問以上あれば［n問を解く］（`repeatedMistakesCriteria`。途中の演習があれば確認ダイアログ）。
- 教材が1冊も無ければ、ホームと同じ取り込みの案内。

#### S13 学習カレンダー（PR 19）
```
┌──────────────────────────────────┐
│ ‹ ホーム      学習カレンダー          │
├──────────────────────────────────┤
│ ┌──────────────────────────────┐ │
│ │ 5日連続・今日 12問               │ │ 見出し（h2）
│ │ いちばん長く続いた日数: 12日      │ │
│ └──────────────────────────────┘ │
│ 日ごとの回答数                      │
│ ┌──────────────────────────────┐ │
│ │    9月  10月        11月    12月 │ │ 列が週（13週・日曜始まり）
│ │ 日 □ □ ■ □ …                   │ │ 行が曜日
│ │ …                               │ │
│ │               少 □ ▢ ▣ ▤ ■ 多 │ │
│ │ 色が濃いほど多く解いた日です（…） │ │
│ └──────────────────────────────┘ │
│ 直近13週間: 学習した日 42日・回答 1,234問 │
└──────────────────────────────────┘
```
- 見出しはホームのカードと同じ文（`streakText`）。その下に「いちばん長く続いた日数: n日」。
- カレンダーは表（`<table>`。見えない見出し「直近13週間の日ごとの回答数（列が週、行が曜日）」）。列の見出しは見える月（最初の週と1日を含む週だけ）と読み上げの「12月6日からの週」、行の見出しは曜日。マスは色の濃さ（0問は枠だけ。`CALENDAR_LEVEL_THRESHOLDS` の 1・10・20・40問以上で1段ずつ濃く。アクセントの色を混ぜる）で、読み上げの文「12月10日（木） 12問」「… なし」を持つ（数は色だけで示さない）。今日のマスは枠で囲む。今日より後のマスは空。
- 凡例「少 □…■ 多」（読み上げない）と説明「色が濃いほど多く解いた日です（1問・10問・20問・40問以上で1段ずつ濃くなります）。枠で囲んだ日が今日です。」、表の下に「直近13週間: 学習した日 42日・回答 1,234問」。
- 13週と曜日の列は、iPhone の幅（390pt）で横にはみ出さない（列の幅いっぱいの正方形のマス）。読むだけの画面で、ここから演習は始めない。
- 「今日」は `useNow`（0時と前面に戻ったときに切り替える）。

#### S14 問題の検索（PR 24）
```
┌──────────────────────────────────┐
│ ‹ ホーム        問題を探す            │
├──────────────────────────────────┤
│ 探す語                               │
│ ┌──────────────────────────────┐ │ 入力欄（開いたらすぐに打てる）
│ │ みかん法12                    ✕ │ │
│ └──────────────────────────────┘ │
│ 2文字以上で探します。問題文・選択肢… │
│ 検索の結果 11問                      │
│ ┌ GK01-0012                       ┐ │ タップで S5
│ │ GK01・架空の大分類A・基礎          │ │
│ │ [問題文] 架空のアルゴリズム「■みかん法12■」…│ 当たった語は太字・下線・薄い色
│ ┌ GK01-0120 …                     ┐ │
├──────────────────────────────────┤
│ [ 11問を解く ]                        │ 31問以上なら［先頭の30問を解く］
└──────────────────────────────────┘
```
- ホームのヘッダーの虫めがね（「問題を探す」。設定の左）から開く。入力欄（`type="search"`・`role="search"` のフォーム）は語が無いときだけ開いてすぐに打てるようにする。
- 打つたびに探す（`useDeferredValue` で入力を先に描く）。語は URL（`?q=`）に履歴を増やさずに入れ、S5 から戻ったときに同じ結果に戻る。日本語の変換を乱さないよう、入力はこの画面で持ち、URL には後から写す。語は保存しない（URL の外には残さない）。
- 2文字未満なら案内（「2文字以上で探します。問題文・選択肢・解説・分類・問題 ID から探し、空白で区切るとすべての語を含む問題を探します。」）だけ。当たらなければ「当たる問題がありません。語を変えてみてください。」。
- 見出しは「検索の結果 11問」（多ければ「…（先頭の100問を出します。語を足すと絞り込めます）」。`SEARCH_DISPLAY_LIMIT`）。行はカード（全体が S5 へのリンク）で、問題 ID・問題の上の小さな行（`QuestionMeta`。追加した問題は「追加」の印）・当たった箇所（欄の名前「問題文」「選択肢イ」「エの解説」「総合解説」「分類」「問題 ID」の枠付きの印と、前後 `SEARCH_SNIPPET_RADIUS`（24）文字。切ったところに「…」、改行は空白）。肢の記号は教材の記号（S5 と同じ）。当たった語は `<mark>` で、色だけでなく太字と下線でも示す。抜き出しは画面に出すだけ。
- 下の固定バーに［n問を解く］（`SEARCH_QUIZ_LIMIT`＝30問より多ければ［先頭の30問を解く］）。`useStartQuiz` の `beginSearch` で、途中の演習があれば確認ダイアログ。始めたら S14 を置き換えて S3 を開く。「続きから」の見出しは「検索した問題」。

#### S15 用語カード（PR 34）
```
┌──────────────────────────────────┐
│ ‹ ホーム        用語カード            │
├──────────────────────────────────┤
│ 覚えた 3 / 20語                      │
│ ▓▓░░░░░░░░░░                      │
│ ┌──────────────────────────────┐ │
│ │          架空の用語               │ │
│ │ ──────────────────────────── │ │ ここから下は［意味を見る］の後
│ │ 架空の用語の短い説明。              │ │
│ │ GK01-0001 の解説より               │ │
│ └──────────────────────────────┘ │
├──────────────────────────────────┤
│ [  まだ  ] [  覚えた  ]               │ めくる前は［意味を見る］だけ
└──────────────────────────────────┘
```
- 始める前に範囲（すべて・用語のある科目。語の数を添える）を選ぶ。選ばなければすべて。
- ［意味を見る］で説明と、出てきた問題の ID（3問まで。多ければ「ほか n問」）を出し、意味へフォーカスを移す。［まだ］［覚えた］で次のカードへ進み、用語へフォーカスを移す。
- 1回（20語まで）を終えたら「20語を見返しました」と残りの語の数。残りがあれば［続ける］、いつでも［範囲を選ぶ］。
- 用語が無ければ、やさしい解説のファイルを取り込む案内。

### 5.4 UI 方針

- **片手・親指**: 主要な操作（次へ・始める・保存する）は画面下部の固定バー（`BottomActionBar`。`safe-area-inset-bottom` を考慮）。タップ領域は 48×48pt 以上、選択肢は行全体がボタンで高さ 56pt 以上、選択肢の間は 12pt 以上あける。
- **「次へ」はいつでも押せる**: 解説を読み終えなくても押せる。押したら次の問題の先頭（画面の一番上）を出す。
- **正誤は色だけで示さない**: 「○ 正解」「✗ 不正解」の記号と文字、枠の太さ・形でも示す。
- **読みやすさを優先**（選択肢と解説が長い。1問の解説は平均約650字）:
  - 文字の大きさ: 標準 17px（iOS の本文と同じ）・大 19px・特大 21px（設定）。行間は本文 1.75、選択肢 1.6。段落の間をあける。1行が長くなりすぎないよう、横長の画面では幅を 40em までにする。
  - 文字の色は背景に対して 4.5:1 以上（ライト・ダークの両方）。
  - 解説の見出し（「ウ（正解）の解説」「総合解説」）は太字で区切る。
- **色の名前**（`tokens.css`）: 正解は `--color-success`（文字・枠）と `--color-success-soft`（背景）、誤りは `--color-danger` と `--color-danger-soft`。☆ を付けたときはヘッダーの上の `--color-bookmark`（黄色）。ライト・ダークの両方で、文字と背景の組み合わせが 4.5:1 以上になることを `tokens.test.ts` で確かめる。
- **ダークモード**: `prefers-color-scheme` で切り替える（mochimono-check の `tokens.css` の作りを使い、色はこのアプリ用に変える）。
- **読み上げ**: 固定バーは「操作」の領域、採点の結果は `role="status"`。ボタンの名前は見えている文字を含め、名前を別に付けるときは見えている文字から始める（「DL基礎（GK03 ディープラーニング基礎・要素技術）」。音声で操作するときに見えている名前で押せるように）。見出しは段を飛ばさない（解説の見出しは、h1 のすぐ下の演習・問題の詳細では h2、模試の結果では h3）。
- **確かめ方**（PR 16）: 主な画面とダイアログを axe で調べる通しのテスト（`e2e/a11y.spec.ts`。WCAG 2.2 の A・AA と axe のおすすめ、ライトとダークの両方）。本番ビルドを Lighthouse でも手元で調べる（7.1）。片手での操作は実機で確かめる（7.3）。
- **UI の文言は日本語**。
- 削除・バックアップの読み込み・新しい演習で途中を終わらせるときは確認ダイアログ。

### 5.5 PWA・新しい版・エラーの画面（mochimono-check から引き継ぐ）

- **PWA**: `vite-plugin-pwa`、`display: standalone`、`start_url`・`scope` は `/g-kentei-study/`、iOS 用の `apple-touch-icon` と meta。アイコンは試験団体のロゴなどを使わない自作のもの。
- **オフライン**: アプリ本体（HTML・JS・CSS・アイコン）はプリキャッシュする。問題と記録は IndexedDB にあるので、取り込んだ後はオフラインでも演習できる（通しのテストで確かめる。7.1）。pdf.js と補助ファイルはプリキャッシュしない（4.1）。
- **保存領域の永続化**: 起動時に `navigator.storage.persist()` を頼む（`persistentStorage.ts`）。結果は設定の画面に出す。
- **新しい版への切り替え**: Service Worker は `autoUpdate`。開いたままの古い版が、消えた分割ファイルを読み込もうとして失敗したら（`vite:preloadError`）、一度だけ読み込み直す（`staleVersion.ts`。10秒以内に読み込み直していたら繰り返さない）。通信が無いとき（`navigator.onLine` が false）の失敗は古い版のせいではないので読み込み直さず、エラーをそのまま画面に渡す（取り込みの画面で pdf.js を読めないときに「取り込みにはインターネット接続が必要です」を出すため。PR 16）。演習の途中でも、回答と位置は答えるたびに保存しているので失われない。DB の版が上がったときの扱いは 3.4。
- **エラーの画面**: 最上位の `ErrorBoundary` と、ルートのエラー（`NotFoundPage`）に、たたんだ「詳しい内容」（エラーの文・画面・版・日時。`ErrorDetails`）を出す。どこにも送らない。エラーの文に教材の文が入らないようにする（解析の問題点は番号と種類だけ）。
- **保存領域が使えない**（プライベートブラウズ・容量不足など）: 「この端末に保存できません」と原因の見当（ホーム画面に追加して使う・空き容量）を出す。
- **モーダル**: `<dialog>` の `showModal()` を使う mochimono-check の `Modal`（中央のダイアログ・下からのシート）をそのまま使う。

---

## 6. mochimono-check から流用するファイルの一覧

mochimono-check は変更しない。必要なファイルを写して使う。名前・キーの接頭辞（`mochimono-check:` → `g-kentei-study:`）・コメントの参照先（design.md の節番号）は直す前提で、それ以外を変えないものを「そのまま」とした。テスト（`*.test.ts`）は対象と一緒に写す。

### 6.1 そのまま使う

| ファイル | 用途 |
|---|---|
| `src/domain/shared/Clock.ts`・`IdGenerator.ts` | 現在時刻・ID の抽象 |
| `src/domain/shared/LocalDate.ts`（＋テスト） | 試験日・今日の目標・復習の日付 |
| `src/infrastructure/SystemClock.ts`・`UuidGenerator.ts` | |
| `src/infrastructure/persistentStorage.ts`（＋テスト） | 保存領域の永続化 |
| `src/application/SerialExecutor.ts`（＋テスト） | 変更操作を1つずつ |
| `src/infrastructure/backup/BackupFileGateway.ts`（＋テスト） | （第2段階）共有シート・ダウンロード・ファイル選択 |
| `src/infrastructure/serialization/fieldReaders.ts`・`errors.ts`・`versionedRoot.ts` | 未検証のデータの読み取り・壊れたデータ・新しい形式のエラー |
| `src/ui/components/Modal.tsx`・`ConfirmDialog.tsx`・`BottomActionBar.tsx`・`ErrorDetails.tsx`・`StatusMessage.tsx` | モーダル・確認・固定バー・エラーの詳しい内容 |
| `src/ui/hooks/useFitToVisualViewport.ts`・`usePrefersReducedMotion.ts` | シートがキーボードに隠れない・動きを減らす設定 |
| `src/ui/format/errorDetails.ts`（＋テスト） | 「詳しい内容」の行 |
| `src/ui/ServiceContext.tsx` | サービスの配布 |
| `src/ui/hooks/msUntilNextLocalMidnight.ts`（＋テスト） | 0時で「今日」を切り替える（12時の切り替えの `msUntilNextDayBoundary` は使わないので写さない） |

### 6.2 直して使う

| ファイル | 直すところ |
|---|---|
| `vite.config.ts` | `BASE = '/g-kentei-study/'`、テーマの色。pdf.js の補助ファイルを `pdfjs/` に置くプラグイン（`pdfjsAssets`。置くのは cmaps・標準フォントだけ。4.2）・版の ID（`__APP_BUILD_ID__`）はそのまま。PWA の manifest（名前「G検定 学習」・短い名前「G検定」・説明）、`workbox.cacheId: 'g-kentei-study'`、`globPatterns` から mp3 を外す、`importScripts: ['push-sw.js']` を外す。`checkSupabaseEnv` を外す。Vitest の `include` に `scripts/**/*.test.ts` を足す（`TZ=Asia/Tokyo` はそのまま） |
| `package.json` | 名前・依存（`@supabase/supabase-js` を外す。開発用に `fake-indexeddb` を足す）。`check:materials` のスクリプトを足す |
| `tsconfig.json`・`tsconfig.app.json`・`tsconfig.node.json`・`tsconfig.e2e.json` | `include` から `contract` を外し、`scripts` を足す |
| `eslint.config.js` | 無視するパスから `worker/` を外す。domain の禁止に `Math.random`・`indexedDB` を足す。全体に `localStorage.clear`・`sessionStorage.clear` の禁止（`no-restricted-properties`）を足す |
| `playwright.config.ts` | 開発サーバーは1つ（`VITE_FAKE_PDF=1`）。共有モードの project を外す。オフラインの確認用に本番ビルド（`vite preview`）の project を足す（PR 16。7.1） |
| `e2e/support.ts` | 時刻の固定は残し、天気・祝日の偽物を外して外部への通信をすべて止める。架空の教材の取り込みの手順を足す |
| `.github/workflows/ci.yml` | worker の手順を外し、最初に教材チェック（`npm run check:materials`）を足す |
| `.github/workflows/deploy.yml` | worker・Supabase の変数の手順を外し、最初に教材チェックを足す |
| `.gitignore` | `*.pdf`（大文字も）・`tests/fixtures/` を必ず入れる |
| `index.html` | 題名・説明・テーマの色・アイコンのパス・ホーム画面の名前 |
| `src/main.tsx` | 共有モード・偽物の共有モードを外す。IndexedDB を開く（新しい版・使えないときのエラーの画面）。`VITE_FAKE_PDF` の分岐 |
| `src/App.tsx` | ルート（5.1）。共有モードのゲート・通知の移動を外す |
| `src/composition.ts` | 組み立ての形（`createServices(options)` で実装を差し替えられる）は残し、中身をこのアプリのサービスにする |
| `src/vite-env.d.ts` | 環境変数を `VITE_FAKE_PDF` だけにする |
| `src/application/errors.ts` | `UserFacingError` だけ残す（`OfflineError`・`RemoteServiceError` は外す） |
| `src/application/BackupService.ts`（＋テスト）・`ChecklistSerializer.ts` → `application/backup/BackupService.ts`・`BackupSerializer.ts` | （第2段階）中身を学習記録と設定に。ファイル名の接頭辞。読めない理由（ほかのアプリ・新しい版・壊れている）を分け、読み込む前に中身を確かめる `inspect` を足す |
| `src/application/info/PdfReader.ts` → `application/import/PdfReader.ts` | `readPageTexts`・`renderPages` を `readPages`（断片と座標）に置き換える |
| `src/application/info/importErrors.ts` → `application/import/importErrors.ts` | `FileReadError`（PDF だけ）を残し、AI の読み取りのエラーを外す |
| `src/infrastructure/pdf/PdfJsReader.ts` | 4.2。画像化（`renderPages`・canvas）を外し、座標を左上原点に変換して断片を返す。進み具合と中止 |
| `src/infrastructure/pdf/textLayout.ts`（＋テスト） → `src/domain/textbook/lineLayout.ts` | 解析をドメインに置くため移す。y を下向きに、行を文字列でなく「y 付きの行」で返す、タブは使わない |
| `src/infrastructure/pdf/PdfJsReader.fixture.test.ts` | 期待値ファイルをやめ、「全冊 150問合格」を確かめる。失敗の表示に教材の文を出さない |
| `src/infrastructure/serialization/migrations.ts`（＋テスト） | 移行の書き方（版 n → n+1 を1つずつ、新しい形式は別のエラー）を残し、中身を IndexedDB のレコードの移行にする（3.4） |
| `src/infrastructure/repository/LocalStorageKeyStore.ts` | 設定の1キーの読み書きに使う（エラーの型の import 先） |
| `src/ui/staleVersion.ts`（＋テスト） | キー `g-kentei-study:stale-reload-at` |
| `src/ui/components/ErrorBoundary.tsx` | ログの接頭辞 |
| `src/ui/pages/NotFoundPage.tsx` | 題名・戻り先の文言（「ホームへ」） |
| `src/ui/components/PageHeader.tsx`・`src/ui/navigation.ts` | 共有モードの帯（`PageHeaderBannerContext`）を外す |
| `src/ui/components/icons.tsx` | 使うアイコン（戻る・設定・閉じる・○・✗・☆）だけ残す |
| `src/ui/format/errorMessage.ts`（＋テスト） | このアプリのエラーの型にする |
| `src/ui/hooks/useNow.ts` | 12時の切り替え（アドバイスの対象日）を外し、0時と前面に戻ったときだけにする |
| `src/ui/styles/tokens.css`・`base.css`・`components.css`・`index.css` | 色（このアプリの色）・文字の大きさの設定・読みやすさの値。部品はボタン・モーダル・固定バー・ヘッダー・エラーの画面の分だけ写す |
| `src/testing/fakes.ts` | 固定の Clock・IdGenerator だけ残す |

### 6.3 使わない

| 対象 | 理由 |
|---|---|
| Supabase・ログイン・世帯の共有（`supabase/**`、`src/infrastructure/supabase/**`、`src/application/auth/**`・`household/**`、`src/ui/shared/**`、`src/domain/household/**`・`account/**`、`compositionShared.ts`、`SharedSessionController`・`CurrentMemberProvider`・`ConnectionStatus`・`BrowserConnectionStatus`・`BrowserLifecycle`・`LocalUploadState*`、`src/dev/fakeSharedRuntime.ts`、`src/testing/Fake*`（固定の時計などを除く）、`e2e/shared/**`、`docs/supabase-setup.md`） | 持ち込まない（要件）。同期は見送り（8.3） |
| Cloudflare Workers・Gemini（`worker/**`、`contract/**`、`src/infrastructure/relay/**`、`src/application/advice/**`・`info/**`（PdfReader・importErrors を除く）、`src/domain/advice/**`・`info/**`、`compositionAdvice.ts`、`src/config/advice*`、`src/infrastructure/image/**`、`docs/worker-setup.md`・`design-advice.md`） | 持ち込まない（要件）。教材を外部に送らない |
| 天気（`src/domain/weather/**`、`src/infrastructure/weather/**`、`WeatherSky`） | 持ち込まない |
| 祝日（`japaneseHolidays.ts`、`src/infrastructure/holidays/**`） | 持ち込まない |
| プッシュ通知（`compositionPush.ts`、`src/application/push/**`、`src/infrastructure/push/**`、`src/domain/notification/**`、`public/push-sw.js`、`docs/push-setup.md`） | 持ち込まない |
| 電車パレード・季節の飾り（`TrainParade`、`src/config/vehicles.ts`・`seasonalImages.ts`、`public/vehicles/**`・`seasonal/**`、`assets/**`、`scripts/*.py`、`src/infrastructure/motion/**`、`ParadeMotionPreference`・`SkyPreference`、`docs/vehicles.md`・`seasonal.md`） | 持ち込まない |
| スタンプ（`src/domain/stamps/**`、`src/application/stamps/**`、`Stamp*`） | 持ち込まない |
| `.github/workflows/keepalive.yml`・`db-test.yml` | 持ち込まない |
| 持ち物チェックの本体（`src/domain/checklist/**`、`ChecklistService`、`ChecklistMapper`・`ChecklistDto`・`JsonChecklistSerializer`、`LocalStorage*Repository`（`LocalStorageKeyStore` を除く）、持ち物・リストの画面と部品、`public/item-icons/**`、`src/ui/item-icons/**`） | アプリが違う。考え方（導出・イミュータブル・集約単位の保存）だけ引き継ぐ |
| 効果音（`src/infrastructure/sound/**`、`SoundFeedback.ts`、`public/sounds/**`） | 要件に無い（欲しくなったら `WebAudioSoundPlayer` を流用できる） |
| 文章で送る（`TextShareGateway`） | 教材の文を外に出す入口になるので使わない |
| `normalizeForMatching`・長押し・元に戻す・子どもモードなどの部品 | 使う場面が無い |

---

## 7. 実装の順番

プルリクエスト1つずつの大きさに分ける。各 PR で「動く・テストが通る・教材チェックが通る」状態にする。第1段階を最短で使い始められるよう、**実物の PDF が読めるか（いちばん不確かなところ）を早めに確かめ**、取り込み → 演習の順に作る。

| # | PR | 内容 | 完了条件 |
|---|---|---|---|
| 1 | 雛形と教材ガード | Vite + React + TS（strict）、Vitest、ESLint（レイヤー・domain の禁止・全消去の禁止）、Playwright の雛形、`.gitignore`、`scripts/check-no-materials.mjs`＋テスト、`ci.yml`、`storageKeys.ts`＋テスト、空のホーム | `npm run dev`・`test`・`lint`・`build`・`check:materials` が通る。CI が緑 |
| 2 | 公開経路と PWA | `deploy.yml`、PWA（manifest・アイコン・Service Worker）、`index.html`、`staleVersion`・`ErrorBoundary`・`ErrorDetails`・`NotFoundPage`・`persistentStorage`、`tokens.css`（ダークモード・文字の大きさ） | 公開 URL で空のホームが見え、iPhone でホーム画面に追加できる |
| 3 | ドメイン: 問題と解析 | `SubjectCode`・`QuestionId`・`Difficulty`・`ChoiceKey`・`Question`・`Textbook`、`lineLayout`・`TextbookParser`・`TextbookValidator`、`src/testing/fictionalTextbook.ts` | 架空の教材で、全問合格・各問題点・年の誤認・数え直しのテストが通る（UI なし） |
| 4 | PDF の読み取り | `PdfJsReader`（座標の変換・進み具合・中止）、vite の pdf.js の補助ファイル、`PdfReader`・`FileReadError`、`PdfJsReader.fixture.test.ts` | **手元で実物6冊を `tests/fixtures/` に置くと、全冊「150問中150問」になる**（CI ではスキップ） |
| 5 | 問題の保存 | `idb.ts`・`database.ts`（版・新しい版のエラー・開き直し・`versionchange`）、`IndexedDbQuestionRepository`・`InMemoryQuestionRepository`、`TextbookImportService`、`changeChannel` | `fake-indexeddb` で保存・置き換え・削除・新しい版の拒否のテストが通る |
| 6 | 取り込みの画面 | S6（複数の PDF・進み具合・冊ごとの結果・科目の選択・保存）、S7 の教材データの欄、`FakePdfReader`（`VITE_FAKE_PDF=1`）、通しのテスト（取り込み） | iPhone で実物6冊を取り込め、ホームに科目ごとの問題数が出る |
| 7 | ドメイン: 回答と出題 | `Answer`・`LearningRecord`・`LearningRecords`・`ChoiceOrder`・`Random`・`QuizCriteria`・`QuestionSelector`・`QuizSession`、`IndexedDb*`（answers・sessions）＋InMemory、`QuizService`・`LearningService`（overview）、`SettingsStore`・`LocalSettingsStore` | サービス経由で「始める → 答える → 次へ → 閉じて再開」がテストで確かめられる |
| 8 | 演習の画面 | S3（即採点・解説の順・固定の［とばす］［次へ］・所要時間・シャッフルの記号の併記）、S4（`QuizService.retry`）、S5、ホームに仮の［全科目・未回答から10問］と「続きから」、通しのテスト（演習・再開・結果・やり直し） | **iPhone で勉強を始められる**（解いて記録が残り、閉じても続きから再開できる） |
| 9 | ホームと出題条件・設定 | S1（続きから・すぐに解く・科目の一覧）、S2（科目・難易度・未回答・順番／シャッフル・問題数・該当 n問）、S7（選択肢のシャッフル・文字の大きさ）、通しのテスト（出題条件から始める） | **第1段階の機能要件をすべて満たす** |
| 10 | 間違いノートとブックマーク | `isInMistakeNotebook`・`Bookmark`、出題条件の対象に追加、S8、S3 の☆、ホームの「今日の復習」 | 間違えた問題が2回連続の正解で卒業する |
| 11 | バックアップ | `BackupService`・`JsonBackupSerializer`（レコードの移行を共用）・`BackupFileGateway`、S7 | 書き出したファイルに教材が入っていない・読み込みで元に戻せる |
| 12 | 試験日と今日の目標 | `StudyPlan`、設定の試験日、ホームの表示、0時の切り替え（`useNow`） | 第2段階の機能要件をすべて満たす |
| 13 | 模試 | `MockExam`・`selectForMockExam`・`MockExamService`、S9〜S11、D2 | 29問20分を最後まで解いて結果と解説が見られる。閉じても時間が進む |
| 14 | 学習診断 | `LearningStats`・`recommend`、S12、診断から演習を始める | 科目・大分類・難易度の正答率と提案が出る |
| 15 | 間隔をあけた復習 | `ReviewPolicy`・`IntervalReviewPolicy`、出題条件の「復習の日が来た問題」、ホームの「今日の復習」を予定日で | 第3段階の機能要件をすべて満たす |
| 16 | 仕上げ | オフラインの通しのテスト（本番ビルド）、アクセシビリティ（Lighthouse・axe）、実機での片手操作の確認 | 実機で片手で使える |
| 17 | 問題の追加 | 追加問題ファイルの形式・検証（`questionPack.ts`・`npm run check:pack`）・取り込み（S6）、`Question.source`・`reference`、出題条件の絞り込み、「追加」の印、`questionPacks` | 架空の追加問題ファイルを取り込んで解ける。記号の重なりを断れる |
| 18 | 続けやすくする改善 | バックアップの知らせ（`BackupReminder`・設定の `lastBackupAt`）、今日のメニュー（`todayMenu`・`status: 'today'`）、「すぐに解く」の選び方（復習の日 → 学習診断の提案）、復習の予定日を試験日に合わせる（`ExamDateReviewPolicy`） | ホームから1回のタップで今日の分を解ける。7日書き出していないと知らせる。試験日を越える復習が前日に来る |
| 19 | 学習カレンダー | `StudyCalendar`・`LearningService.calendar`、ホームのカード、S13 | 答えた日が続いた日数と日ごとの回答数に出る |
| 20 | 「自信なし」の印 | `AnswerMark`・`answerMarks` ストア（DB の版2）・`LearningRecord` の自信ありの正解・バックアップの版2、S3 の［自信なし］、S5・S8 の表示 | 正解でも自信なしなら間違いノートと復習に入り、自信ありで2回続けて正解すると外れる |
| 21 | 解くペース | `isSlowCorrect`・`SLOW_ANSWER_MS`、`StatsCounts` の所要時間、`status: 'slow'`、S12 の解くペース・S2 の対象 | 学習診断に平均の時間と本番との比べが出て、時間がかかった問題を解き直せる |
| 22 | 同じ誤りの繰り返し | `wrongCountOf`・`repeatedMistakes`・`hasRepeatedMistake`・`REPEATED_MISTAKE_COUNT`、`StatsCounts` の数、`status: 'repeated'`、S3 の知らせ・S5・S8 の印・S12・S2 の対象 | 同じ誤りの肢を2回選ぶと答えた直後に知らされ、その問題を学習診断から解き直せる |
| 23 | 模試の得点の推移 | `mockExamTrend`・`MOCK_EXAM_TREND_POINTS`・`MOCK_EXAM_TREND_RECENT`・`MockExamService.trend`、S9 の得点の推移（`MockExamTrendChart`） | 模試を2回以上解くと正答率の推移と前回との差が出て、直近の回の弱い科目が分かる |
| 24 | 問題の検索 | `searchQuestions`・`src/config/search.ts`、`status: 'search'`・`searchCriteria`、`QuizService.search`・`startSearch`、S14、ホームのヘッダーの虫めがね | 語で問題を探して当たった箇所と問題の詳細を見られ、当たった問題をまとめて解ける |
| 25 | 同じ小分類を続けて解く | `QuizCategory.minor`・`categoryIncludes`・`minorCategoryCriteria`、演習のセッションの分野の小分類、S5 の［同じ小分類の n問を解く］ | 問題の詳細から、同じ小分類の問題をまとめて番号の順に解ける |
| 26 | 1周の見通し | `lapForecast`・`LAP_PACE_WINDOW_DAYS`・`LearningService.lapForecast`、ホームの試験までのカードの1行、S12 の1周の見通し | 直近7日のペースで1周する日が分かり、試験日に間に合わなければ1日あと何問かが分かる |
| 27 | やさしい解説 | やさしい解説ファイルの形式・検証（`easyExplanationFile.ts`・`npm run check:pack`）・取り込み（S6）、`EasyExplanation`・`EasyExplanationRepository`・`easyExplanations` ストア（DB の版3）、`ExplanationList` の一番上の表示（S3・S5・S11）、S7 の数と［消す］ | 架空のやさしい解説ファイルを取り込むと、演習の解説の一番上に出る。正答の記号が違うものは断れる |
| 28 | 復習の配分 | `ExamDateReviewPolicy` の仕上げの期間（`FINAL_REVIEW_DAYS`・`QuestionId.spreadIndex`）、`IntervalReviewPolicy` の確認（`CONFIRM_AFTER_DAYS`）、`freshDays`（今日の目標）、S1・S7・S8 の文言 | 試験日を越える復習が直前の10日に分かれて来る。一度正解しただけの問題が21日後に1回出る。今日の目標が復習の日を残した配分になる |
| 29 | 科目を混ぜる・ホームの並び | `order: 'mixed'`（`QuestionSelector`・`quickStartCriteria`・`todayMenuCriteria`）、S1 のカードの並びと「すぐに解く」のボタン | 今日のメニューと「すぐに解く」で複数の科目が混ざって出る。今日のメニューがある日は「すぐに解く」より上に出る |
| 30 | 実力の目安 | `firstAttemptStats`・`FIRST_ATTEMPT_WEEKS`・`LearningService.firstAttempts`、S12 の実力の目安 | 初めて解いたときの正答率が全体・週・科目ごとに分かり、解き直しても変わらない |
| 31 | 5分だけ解く | `status: 'short'`・`shortQuizCriteria`・`QuizSession.timeBox`、S1 のボタン、S3 の残りの時間、S4 の知らせ | ホームから1回のタップで始め、5分たったところで終わる。閉じても続きから再開できる |
| 32 | 押し間違いの取り消し | `AnswerMark.retracted`・`withoutRetracted`・`QuizSession.retract`・`QuizService.retract`、S3 の［押し間違えたので答え直す］ | 間違えた直後に取り消して答え直せ、取り消した回答が正答率・間違いノート・復習に入らない |
| 33 | 弱点の提案の改善 | `StatsCounts.firstCorrectCount`・`recommend` の `low-first-accuracy`・`weakFirstAccuracyBelow`、S12 の理由 | 解き直しで正答率が上がっただけの分野が、未回答の多い分野より先に出て、解き進めると消える |
| 34 | 用語カード | `termCards`・`TermDeck`・`src/config/terms.ts`、`EasyExplanationService.termCards`・`startTermDeck`、S15、ホームのカード | やさしい解説の用語をめくって見返せる。「まだ」はその回の最後にもう一度出る |
| 35 | 資格の切り替え | `Certification`・`CERTIFICATIONS`・`MockExamRule`・`importedSubjects`・`slowAnswerMsOf`、`createServicesByCertification`・`CertificationSettingsStore`・`CertificationStore`、D3、SG の DB・設定・バックアップの `certification`（4.10） | ホームで切り替えて SG の問題を取り込み、演習・模試・診断・バックアップが資格ごとに分かれて動く。G検定の記録はそのまま |

- PR 1〜2 は mochimono-check から写す量が多いので、写したことが分かるコミットにする。
- PR 4 で実物が読めないと分かったら、PR 3 の定数・規則を直してから進む（設計と違う形式だったら、先に本書と要件を直す）。

### 7.1 通しのテスト（Playwright）

- 実行: `npm run e2e`。project は2つ:
  - `dev`（`offline.spec.ts` 以外）: 開発サーバー（ポート 5184）。下のとおり架空の教材に差し替える。
  - `preview`（`offline.spec.ts`。PR 16）: 本番ビルド（`vite build` してから `vite preview`。ポート 5186）。Service Worker が動き、PDF は本物の pdf.js で読む。架空の教材をテストの中で本物の PDF にして選ぶ（`e2e/fictionalPdf.ts`。`minimalPdf`・`fictionalTextbookPages` を使う。ファイルには書かない）。本番ビルドには `FakePdfReader` が入らない（`import.meta.env.DEV` のときだけ読み込む）ので、差し替えはしない。
- `dev` の project では、開発サーバーを `VITE_FAKE_PDF=1` で立ち上げ、PDF の読み取りを `FakePdfReader`（どのファイルを選んでも架空の教材の断片を返す）に差し替える。選ぶファイルはテストの中でその場で作る（リポジトリには置かない）。ファイルの中身の文字で冊の形を選ぶ: `fake:GK01`（その科目の全問合格の冊）・`fake:GK02:problems`（0041・0107 が不合格）・`fake:GK06:noanswer`（`正答：` の行が無い。調査用の情報が出る）・`fake:empty`（問題が無い）・`fake:broken`（開けない）。それ以外（空など）は見出しに科目の無い冊（科目はファイル名から探す）。
- 画面は iPhone の大きさ・日本時間・Chromium（mochimono-check と同じ）。時刻は固定する（時計が進むことを確かめるテストは `clock.install` で進められるようにする）。外部への通信はすべて止める。
- 確かめる流れ:
  - 取り込み: 架空の教材（全問合格の冊と、問題のある冊）を選ぶ → 結果が出る → 保存 → ホームに問題数。
  - 演習: 始める → 正解をタップ → ○と解説 → 次へ → 不正解 → ✗と正解の肢 → ×で閉じる → ホームの「続きから」→ 同じ問題 → 再読み込みしても同じ問題。
  - 結果: 最後まで進む（とばすも） → 結果の数と行 → 行から問題の詳細と回答の履歴 → 戻る → 間違えた問題をもう一度 → 結果 → ホームの「すぐに解く」。
  - 出題条件（PR 9）: 科目のカード → その科目を選んだ S2 → 難易度・問題数を変えるたびに「該当 n問」が変わる → 始める → 答える → ×でホームに戻る → 科目の進み具合と正答率。前回の条件を覚える（再読み込みしても）・途中の演習があれば確認ダイアログ・教材が無いときの案内。
  - 設定（PR 9）: 選択肢のシャッフルを切る → 教材の記号のまま出る。文字の大きさ → `html` の `data-font-size` と本文の大きさが変わり、再読み込みしても残る。
  - 間違いノート（PR 10）: 間違える → ホームの「今日の復習」→ S8 に「連続正解 0 / 2」→［1問を解く］（途中の演習の確認）→ 正解 → まだ残る（1 / 2）→ もう一度正解 → 外れて空 → S2 の対象「間違いノート」も 0問。時刻は固定なので、回答の前後が分かるよう1回答えるごとに時計を進める。
  - バックアップ（PR 11・12）: 答えて ☆ を付け、文字の大きさと試験日を変える → 書き出す（ダウンロード）→ ファイルに教材の文・問題の項目が無い → 記録と設定を変える → 読み込む（確認ダイアログに日時と数）→ 書き出したときに戻る（再読み込みしても）。まっさらな端末（別のブラウザの保存領域）で読み込み、教材を取り込むと記録が結びつく。ほかのアプリ・壊れた・新しい版のファイルは確認を出さずに理由を出し、何も変えない。
  - 試験日と今日の目標（PR 12）: ホームの案内 → S7 で試験日（今日より前は選べない）→ ホームに「試験まで 10日・今日の目標 30問（済 0）」→ 答えると済が増える（再読み込みしても）→ 試験日を消すと案内に戻る。目標に届くと「達成」。翌朝に前面に戻ると（`focus`）昨日答えた分を除いて出し直し、試験日の当日・過ぎた後（S7 へのリンク）も確かめる。ホームを開いたまま0時を過ぎる場合は、時計を進められるようにして（`clock.install`・`fastForward`）0時の予約で読み直すことを確かめる。
  - ブックマーク（PR 10）: S3 の ☆ → 次の問題では付いていない → 再読み込みしても残る → S8 のブックマークのタブ（最後の回答）→ タブの切り替えで URL が変わる → S2 の対象「ブックマーク」で「該当 1問」→ S5 で ☆ を外す → 戻ると空。2冊で科目のチップで絞る → URL に入り、S5 から戻っても同じ →［n問を解く］はその科目だけ。
  - 模試（PR 13）: 6冊を取り込む → ホームの模試のカード → S9（既定は 29問・20分）→ 始める → 選ぶだけで採点が出ない・見直すの印 → 26問に答えて3問を残す → D2 で「答えた 26問・未回答 3問・見直す 1問」と番号から移る → 時間が進む → ×でホームに戻ると「途中の模試があります」と締め切りの時刻 → 続きから → 終了して採点（確認に未回答・見直すの数）→ S11 の得点・科目ごと（5・5・5・5・5・4）・開くと解説・間違い・未回答だけに絞る → 戻ると S9 の結果の一覧 → ホームの間違いノートに模試で間違えた数。時間（時計を進められるようにして `fastForward`）: 1冊だけなら取り込んだ科目だけの知らせ → 閉じている間に進む（開き直すと残りが減っている）→ 残り5分から「残りわずか」→ 開いたまま 0 になると時間切れで結果へ。閉じている間に締め切りを過ぎた模試は、ホームでは途中の模試にならず結果の一覧に入る。
  - 学習診断（PR 14）: 2冊を取り込む → ホームの学習診断のカード → 答えていないので未回答の多い分野（30問）から3つ → 科目のカードから出題条件（順番どおり）で大分類A の10問を4問正解 → 大分類A が「正答率 40%（回答済み 10問）」で一番上、次が未回答の分野 → 科目の行（40%・すべての回答では 40%）を開くと大分類ごと → 難易度ごと（基礎 100%・標準 20%・応用 0%）→［解く］で大分類A の演習（S3 の分類の行）→ ×でホーム（「続きから」の見出しに分野）→ 未回答の分野の［解く］は途中の演習を確かめてから、続きの未回答から順番どおり。教材が無ければ取り込みの案内。
  - 初回の正答率が低い分野の提案（PR 33。`e2e/stats.spec.ts`）: 大分類A の10問を4問正解 → 間違えた6問を解き直して全部正解 → 学習診断の一番上が大分類A で「初回の正答率 40%（今は 100%）未回答 20問」→［解く］で大分類A の未回答から始まる。
  - 間隔をあけた復習（PR 15）: 12/10 に間違える → その日はホームの「復習の日が来た問題」が 0問 → 翌日に前面に戻ると（`focus`）1問 → 12/13 に S8 の復習の日のタブ（「予定日 2日前」と決まりの説明）→［1問を解く］（途中の演習の確認）→ 正解 → 0問で空（間違いノートには残る）→ 12/15 もまだ空 → 12/16 に「予定日 今日」。S2 の対象「復習の日が来た問題」は当日 0問・翌日は間違えた 2問だけ → 始める → ホームの「続きから」の見出しに「復習の日」。
  - 一度も間違えていない問題の確認（PR 28。`e2e/review.spec.ts`）: 12/10 に正解 → 12/30 は 0問 → 12/31 に 1問（決まりの説明）→ 正解すると 0問で、その後も出ない。
  - 科目を混ぜる・ホームの並び（PR 29。`e2e/studyPlan.spec.ts`）: 2冊を取り込む → 試験日を入れると、今日のメニューが「すぐに解く」の上に出る →「すぐに解く」で GK01・GK02・GK01 の順 → ×で「続きから」と今日のメニューだけになる → 今日のメニューも同じ順。
  - 実力の目安（PR 30。`e2e/firstAttempt.spec.ts`）: 2冊を取り込む → 答える前は案内だけ → 1問正解・1問不正解で 50% → 翌週に間違えた問題を解き直して正解しても 50% のまま（最新の回答では 100%）→ 新しい問題に正解すると次の週の行が増え、科目ごとの数も変わる。
  - 5分だけ解く（PR 31。`e2e/shortQuiz.spec.ts`）: 「すぐに解く」のカードから始める → 答えるたびに残りの時間が減る → 閉じて3時間後に続きから（2分だけ数える）→ 5分たつと［結果を見る］→ 出した3問だけの結果と知らせ → やり直しは時間で区切らない。試験日があれば今日のメニューのカードにだけ出て、復習の問題から出る。
  - 押し間違いの取り消し（PR 32。`e2e/retract.spec.ts`）: 間違える → 取り消す → 答える前に戻る（再読み込みしても）→ 正解（取り消しは出ない）→ 2問目は取り消した後にまた間違える → 間違いノートは1問・1問目の履歴は1回・実力の目安は 1 / 2問。
  - 問題の追加（PR 17。`e2e/packs.spec.ts`）: 架空の追加問題ファイルはテストの中で作る（`src/testing/fictionalPack.ts`。ファイルにしない）。1冊と追加問題ファイル（6問）と読めないファイルを選ぶ → カード「T1 架空の教科書 T1」「6問中6問」・読めないファイルは「JSON として読めませんでした」で外す →「保存する（1冊・追加1件・156問）」→ ホームの知らせ → S2 の出どころ（すべて 156問・教材だけ 150問・追加だけ 6問）→ 始める → S3 の「追加」の印・答えると「もとにした箇所: …」→ S7 の一覧と「次に作るファイルの記号: T2」→ 削除（確認ダイアログ）→ 記録が残るので記号は T2 のまま → S2 に出どころが出ない。置き換えと重なり: 同じファイルの8問の版を取り込むと 8問に置き換わる → 別のファイル（別の packId）が T1 を使うと「記号 T1 は取り込み済みのほかのファイルが使っています…」で保存できない → 一度に選んだ2つが同じ記号 T2 ならどちらも保存しない・1つ外すと保存できる → 次の記号は T3。
  - やさしい解説（PR 27。`e2e/easyExplanations.spec.ts`）: 架空のやさしい解説ファイルはテストの中で作る（`src/testing/fictionalEasyExplanations.ts`。ファイルにしない）。追加問題 T1（4問）を保存 → やさしい解説ファイル（3件。1件は正答の記号が違う、1件はまだ無い問題）を選ぶ → カード「3件中2件」と「T1-0002 取り込み済みの問題と正答の記号（correctKey）が違います」→「保存する（やさしい解説2問ぶん）」→ ホームの知らせ → S5 の解説の一番上に「やさしい解説」・本文・ひとことポイント・用語 → 断った問題には出ない → S7 の「やさしい解説 2問ぶん」→ 削除（確認ダイアログ）→ 出なくなる。アクセシビリティ（`a11y.spec.ts`）で取り込み・S5・削除の確認ダイアログを調べる。
  - 用語カード（PR 34。`e2e/terms.spec.ts`）: やさしい解説が無いうちはホームにカードが無く、S15 は案内 → 2問ぶん（と取り込んでいない科目の1問ぶん）を取り込む → ホームのカード → 範囲は2語 → 1枚目をめくって［まだ］→ 2枚目を［覚えた］→ 1枚目がもう一度出る →［覚えた］→「2語を見返しました」。
  - 資格の切り替え（PR 35。`e2e/certification.spec.ts`）: G検定の冊を取り込んだ後に SG へ切り替え → 問題なしの案内 → S6 に PDF の欄が無く、`T1` のファイルは断る → `S1` を保存して解く → 開き直しても SG → G検定に戻すと途中の演習も SG の科目も無い。模試は15問で科目B が3問・科目ごとの得点が6科目、試験日は資格ごと。
  - 学習カレンダー（PR 19。`e2e/calendar.spec.ts`）: 答える前は「まだ記録がありません」→ 2問で「1日連続・今日 2問」→ 翌日に前面に戻ると「1日連続・今日はまだです」→ 続きから1問で「2日連続・今日 1問」→ S13 の見出し・最長・表のマスの読み上げの文（12/10 は 2問・12/11 は 1問・12/9 はなし）・期間のまとめ → 1日あくと「今日はまだ解いていません」（最長は残る）。
  - 解くペース（PR 21。`e2e/pace.spec.ts`）: 所要時間は `performance.now` で測るので時計を止めずに進める（`clock.install`・`fastForward`。問題が出て次の描画の後に進める）。答える前は案内だけ → 90秒で正解・90秒で不正解・30秒で正解 → S12 に「1問あたり 平均 1分10秒」「本番のペース（約41秒）より 29秒遅いです。」「時間がかかった問題 1問」と科目の行の平均 →［1問を解く］（途中の演習の確認）で1問目だけ → 20秒で正解すると 0問・ボタンが消える → S2 の対象「時間がかかった問題」も 0問。
  - 同じ小分類を続けて解く（PR 25。`e2e/sameMinor.spec.ts`）: 1問だけの小分類（0013）の詳細には出ない → 0019 の詳細に「架空の小分類A-1」と 2問 →［同じ小分類の2問を解く］で 0001 → 0019 の順 → ×でホームの「続きから」に「基礎・歴史・架空の小分類A-1」→ 途中の演習があれば確認ダイアログ。アクセシビリティは既存の問題の詳細の確認で見る。
  - 1周の見通し（PR 26。`e2e/lapForecast.spec.ts`）: 試験日が無ければホームに出ず、S12 に「1周まで あと 150問」と見込みを出せないこと・試験日の案内 → 試験日 12/20 で「直近7日は新しい問題を解いていません。1周には1日 15問が必要です」→ 今日 7問に答えても変わらない（今日はペースに入れない）→ 翌朝に前面に戻ると「このままだと 5/2ごろに1周。1日あと 15問で間に合います」→ S12 に「1周まで あと 143問」・ペース 1問・「1日 16問（いまより 15問多く）」→ 試験日を 6/1 にすると間に合う。アクセシビリティは既存のホーム・S12 の確認で見る。
  - 問題の検索（PR 24。`e2e/search.spec.ts`）: ホームのヘッダーの虫めがね → S14（入力欄にすぐ打てる・案内）→ 1文字では探さない →「みかん法12」で 11問・先頭は GK01-0012 の問題文で語に印・URL に語 → S5 → 戻ると同じ語と結果 → 全角の大文字（「ＧＲＡＤＩＥＮＴ」）で 21問 → 問題 ID（小文字）で1問・「問題 ID」の欄 → 当たらない語は案内で［解く］なし →「みかん法1」で 62問 →［先頭の30問を解く］で 30問の演習 → ×でホームの「続きから」が「検索した問題」。
  - 模試の得点の推移（PR 23。`e2e/examTrend.spec.ts`）: 2冊を取り込む → S9 に推移は出ない → 何も選ばずに終える → 「最新 0%（0 / 29問）」と「2回以上解くと…」・グラフなし・「科目ごと（直近1回）」に弱い科目なし → GK01 の問題だけ正解して終える → 「前回より nポイント上がりました」・グラフの読み上げ（古い順に 0% と n%）・「科目ごと（直近2回）」の先頭が GK02 で「弱い科目」→ 1回ずつの数は「これまでの結果」。アクセシビリティ（`a11y.spec.ts`）で推移のある S9 もライト・ダークで調べる。
  - 同じ誤りの繰り返し（PR 22。`e2e/repeated.spec.ts`）: 1問目・2問目でイ（教材の記号）を選んで間違える（まだ知らせない）→ 間違いノートの［2問を解く］で1問目にまたイ → 結果の下に「前にもこの肢（…）を選んで間違えています（2回目）」→ 間違いノートでは1問目の行だけに「同じ誤り」→ S5 に「同じ誤り: イを2回選んで間違えています」→ S12 に「同じ誤りを繰り返した問題 1問」→［1問を解く］で1問目だけ → S2 の対象でも 1問。
  - 「自信なし」の印（PR 20。`e2e/unsure.spec.ts`）: 1問目は答える前に［自信なし］→ 正解しても押されたまま（再読み込みしても）→ 2問目は押されていない → 正解の後に押す・外す・また押す → 3問目は押さずに正解 → ホームの間違いノートは 2問（1問目・2問目。「連続正解 0 / 2」と決まりの説明）→ 問題の詳細の履歴に「正解（自信なし）」。
  - 続けやすくする改善（PR 18）: 今日のメニュー（`e2e/studyPlan.spec.ts`）: 試験日が無ければ出ない → 試験日 12/20 で「新しい問題 30問」→［今日の分を解く］で 30問 → 間違えて×→「続きから」が今日のメニューでカードは出ない → 翌朝に前面に戻ると「復習 1問＋新しい問題 30問」→ 昨日のメニューが途中なので確認ダイアログ → 31問で、昨日間違えた問題が先に出る。バックアップの知らせ（`e2e/backup.spec.ts`）: 答えた日は出ない → 7日後に「まだバックアップを書き出していません…」→ S7 の「前回の書き出し: まだありません」→ 書き出すと日時が出て、再読み込みしても残り、ホームの知らせが消える。
  - オフライン（PR 16。`preview` の project）: Service Worker がこのページを受け持つまで待つ → 架空の教材の PDF を本物の pdf.js で取り込む → 通信を切って（`context.setOffline`）再読み込み → ホームと問題数 → 「すぐに解く」で答える・次へ・×で「続きから」→ 遅れて読み込む画面（学習診断・設定）も開ける → 開き直しても記録が残る。通信が無いときは［PDF を選ぶ］で「取り込みにはインターネット接続が必要です（教材は送信しません）」、選べてしまっても冊に同じ理由が出る（読み込み直さない。5.5）。追加問題ファイルは通信が無くても取り込める（PR 17）。
  - アクセシビリティ（PR 16。`e2e/a11y.spec.ts`）: 次の画面を axe（`@axe-core/playwright`）で調べ、WCAG 2.2 の A・AA と axe のおすすめ（best-practice）の違反が無いことを、ライトとダークの両方で確かめる。動きは止める（`reducedMotion: 'reduce'`）。失敗の表示は規則の名前と場所（色の濃さは色と比）だけ。
    - ホーム（教材なし・あり）・取り込み（全問合格・問題のある冊・科目が分からない冊）
    - 演習（答える前・不正解・正解とブックマーク・［自信なし］を押したところと押して答えたところ（PR 20））・結果・問題の詳細
    - 出題条件・新しく始めるときの確認ダイアログ・復習の3つのタブ・学習診断（科目を開いたところ）・設定
    - 模試の準備・模試・問題の一覧・結果（問題を開いたところ）・見つからない画面
    - 追加問題（PR 17）: 取り込み（合格・読めない・記号が重なる追加問題ファイル）・出題条件の出どころ・演習（「追加」の印・もとにした箇所）・設定の追加問題の一覧と削除の確認ダイアログ
    - やさしい解説（PR 27）: 取り込み（合格・読めないやさしい解説ファイル）・問題の詳細の一番上のやさしい解説・設定の数と削除の確認ダイアログ
    - ホームの今日のメニューとバックアップの知らせ（PR 18）
    - 学習カレンダー（PR 19）
    - 模試の準備の得点の推移（PR 23）・問題の検索（語なし・結果。PR 24）
- Lighthouse（PR 16）: 依存には入れず、公開の前などに手元で本番ビルドを調べる（`npx vite build && npx vite preview --port 5186` を動かし、`npx lighthouse http://localhost:5186/g-kentei-study/ --only-categories=performance,accessibility,best-practices,seo`。Chrome が要る）。教材が入っていない状態の画面（ホーム・取り込み・設定・出題条件）しか見られないので、教材が入った画面は axe の通しのテストで見る。PR 16 の時点ではどれもアクセシビリティ・おすすめ・SEO が 100、速さが 99〜100。
- 失敗したら `test-results/`（スクリーンショット）を CI に残す。中身は架空の問題だけ。

### 7.2 CI の教材チェック（`scripts/check-no-materials.mjs`）

`npm run check:materials`。CI（`ci.yml`・`deploy.yml`）の最初の手順で動かし、1つでも見つかれば失敗させる。手元でもコミットの前に動かす。

調べるのは、コミットされているファイルと、まだコミットしていないが `.gitignore` で除かれていないファイル（次の `git add` で入ってしまうもの）。表の「全部」はこの範囲。

| 調べること | 対象 | 失敗の条件 |
|---|---|---|
| PDF | 全部 | 拡張子が `.pdf`（大文字・小文字を問わない）。拡張子が違っても中身が `%PDF-` で始まる |
| 実物の置き場所 | 全部 | `tests/fixtures/` の下にファイルがある |
| 教材名 | 全部の文字のファイル（画像などのバイナリは除く） | 教材名を含む。NFKC で正規化し空白を除いてから照らす（半角カナ・間の空白でもすり抜けない）。教材名はスクリプトの中で文字コードの並びとして持ち、スクリプト自身が引っかからないようにする。`CLAUDE.md`・`docs/requirements.md` は対象外 |
| 教材の解説の印 | データファイル（`.json` `.jsonl` `.ndjson` `.csv` `.tsv` `.txt` `.yaml` `.yml` `.xml` `.html`） | `【正】`・`【誤】`・`総合解説：`・`正答：` を含む（抽出した JSON・テキストを捕まえる。ソースのテストの架空の問題は `.ts`、本書は `.md` なので対象外） |
| 大きなデータファイル | データファイル | 200KB を超える（抽出した JSON は約1.9MB。`package-lock.json` は対象外） |
| 追加問題ファイル・やさしい解説ファイル | 全部 | 名前が `.gkq.json` か `.gke.json` で終わる、または `private/` の下にある（4.8・4.9。教材から作った問題・解説を入れない） |

- 失敗したときは、ファイルの名前と理由だけを出す（中身は出さない）。
- 判定は純粋な関数（`findViolations(files)`）にして、架空の内容でテストする（`scripts/check-no-materials.test.ts`）。
- このチェックは最後の網。まず `.gitignore` とコミット前の確認で入れないことが前提（CLAUDE.md）。

### 7.3 実機での確認（PR 16）

通しのテストは Chromium で動かすので、iPhone の Safari での見た目と操作は実機で確かめる（7章の16 の完了条件「実機で片手で使える」）。利用者が公開サイトをホーム画面に追加して、片手（親指）で次を確かめる。

| 場面 | 確かめること |
|---|---|
| 起動 | ホーム画面のアイコンから全画面で開く。上のヘッダーが時刻・電池の表示と重ならない。下の固定バーがホームバーと重ならない（`safe-area-inset-bottom`） |
| 取り込み | ファイルアプリから PDF を6冊まとめて選べる。進み具合が出て、保存できる |
| 演習 | ［始める］［続きから］・選択肢・［次へ］・［とばす］・☆・×を親指で押せる（押し間違えない）。［次へ］で次の問題の先頭が出る。解説を読みながら上下に動かしても固定バーが動かない |
| 片手 | 毎日使う操作（始める・答える・次へ・復習の［n問を解く］）が画面の下半分にある。上まで指を伸ばすのは戻る・設定・☆だけ |
| 文字 | 文字の大きさ（標準・大・特大）で問題・選択肢・解説が読める。復習の3つのタブが途中で折り返さない（大・特大では「間違い／ノート」で折り返す） |
| ダーク | 端末をダークモードにすると切り替わり、正解・不正解の色と ○✗ が見分けられる |
| オフライン | 取り込んだ後、機内モードにしてアプリを閉じて開き直しても解ける。機内モードで［PDF を選ぶ］を押すと接続が必要だと出る |
| 再開 | 演習・模試の途中でアプリを閉じて（スワイプで終わらせて）開き直すと続きから。模試の残り時間は閉じている間も減る |
| 日付 | 翌日に開くと、今日の目標と「復習の日が来た問題」が切り替わる |
| バックアップ | 書き出したファイルを「ファイル」に保存でき、読み込める（確認ダイアログが出る） |

うまくいかないところがあれば、画面のスクリーンショット（教材の文が写っていれば見せる相手を選ぶ）と操作を知らせてもらい、直す。

---

## 8. 設計上の判断と、迷った点・確認したい点

### 8.1 設計上の判断

| 判断 | 理由 | 代替案 |
|---|---|---|
| 教材は利用者が端末で取り込み、アプリは教材を1文字も持たずに公開する | 公開リポジトリ・公開サイトに教材を載せない（規約） | ビルド時に教材を同梱（不可） |
| 解析（`TextbookParser`・検証）はドメインの純粋な関数。pdf.js はインフラの `PdfJsReader` だけ | 架空の断片でテストでき、実物が無くても規則を確かめられる | 解析を `PdfJsReader` の中に書く（pdf.js が無いとテストできない） |
| `PdfJsReader` は座標を左上原点・y 下向きにしてから渡す | ページの回転に解析が左右されない。上から下へ読む規則がそのまま書ける | pdf.js の座標（左下原点）のまま渡す |
| 番号は「次に来るはずの番号」だけ採る＋大きい番号で数え直す | 年の誤認を防ぎつつ、1問の取りこぼしで後ろが全部失敗しないように | 次の番号だけ（取りこぼすと後ろが全部欠番になる） |
| 右側は「正答：」の行で区切り、左の番号の境目は位置の確認に使う | 左右の枠の高さがそろっていなくても動く。ずれは検証の参考で分かる（Q2） | 右側も左の番号の高さで区切る（当初の案） |
| 追加した問題も端末で取り込むファイルにし、リポジトリに入れない | 教科書をもとにした問題も公開できない。PDF と同じく「仕組みだけ公開」で守れる（4.8） | 問題をコードやデータとしてリポジトリに入れる（不可） |
| 追加した問題の ID に科目を入れない（`T1-0001`） | 作り直して科目を直しても ID が変わらず、記録が切れない | `GK02-X0001`（当初の案） |
| 模試は教材の PDF の問題だけから出す | 追加した問題は Claude が作ったもので、本番の形に近いとは限らない | 追加した問題も混ぜる |
| 不合格の問題は保存せず、合格分は保存できる | 欠けた問題で誤った採点をしない。1問の不具合で1冊が使えなくならない | 全問合格の冊だけ保存（8.2 Q3） |
| 再取り込みは同じ ID の問題の置き換え（消さない）。学習記録は ID で引き継ぐ | 再取り込みしても記録が残る（要件）。不合格の問題は前の版が残る | 冊ごと消してから入れ直す |
| 記録は回答（`Answer`）を追記するだけ。正答率・間違いノート・復習の予定は導出 | ルールを変えても移行が要らない。バックアップ・将来の同期が回答の和集合で済む | 習得状態・卒業の印を保存する |
| 回答に答えたときの正誤（`isCorrect`）も残す | 後で問題を取り込み直して正答が変わっても、そのときの結果を残す | 毎回問題と照らして計算する |
| 選んだ肢は教材の記号で記録し、表示の順と記号は `ChoiceOrder` | シャッフルの設定に記録の意味が左右されない | 表示の記号で記録する |
| 表示の順はセッションを始めたときに決めて保存する | 再開しても同じ並びで出る | 開くたびに並べ替える |
| 演習の途中のセッションは1つだけ | 「続きから」が1つに決まる。答えは回答として記録済みなので、終わらせても失われない | 複数のセッションを並べて持つ |
| 回答前の操作は［とばす］（記録しない） | 「次へ」を常に下に置きつつ、分からない問題で止まらない | 回答するまで次へ進めない |
| `answer` は回答を先に保存し、次にセッションを保存する | 間で閉じても回答は失われない（同じ問題がもう一度出るだけ） | 2つのストアを1トランザクションで（リポジトリをまたぐ仕組みが要る） |
| 所要時間は裏にいた時間を除き、10分で切る | 放置した時間で平均が壊れない | そのままの経過時間 |
| IndexedDB は1つの DB（`g-kentei-study:main`）に5つのストア。後の段階のストアも版1で作る | 段階ごとに DB の版を上げずに済む。空のストアは場所を取らない | 段階ごとに版を上げてストアを足す |
| DB の版＝保存形式の `schemaVersion`。レコードの移行関数をバックアップと共用 | mochimono-check の「保存とバックアップで同じ移行」を守る | DB の版とレコードの版を別に持つ |
| IndexedDB は自前の薄いラッパー（`idb.ts`） | 依存を増やさない。使う操作は少ない | `idb` ライブラリ |
| 問題は全件をメモリに持つ | 900問・約1.9MB で十分小さい。出題・集計が簡単で速い | 毎回 IndexedDB に問い合わせる |
| pdf.js と補助ファイルはプリキャッシュしない | 大きい（数 MB）。取り込みは最初の数回だけ | プリキャッシュしてオフラインでも取り込めるようにする（8.2 Q15） |
| 保存の名前は `storageKeys.ts` に集め、全消去を ESLint で禁止 | 同じドメインの mochimono-check のデータを壊さない | 各ファイルに名前を書く |
| 科目名は `src/config/subjects.ts`、分類の名前はアプリに持たず取り込んだ問題から出す | 科目名は要件の一覧（教材の問題・解説ではない）。分類の名前は教材の中身なのでリポジトリに入れない | 分類の一覧もコードに持つ |
| バックアップは学習記録と設定だけ。問題は ID で参照 | 教材を書き出さない（要件）。ファイルが小さい | 問題も含める（不可） |
| 乱数は `Random` で注入 | 出題・シャッフルのテストが決まった結果になる | `Math.random` を直接呼ぶ |
| 選択肢のシャッフルは既定でオン（設定で切り替え） | 位置で答えを覚えるのを防ぐ。教材の記号は答えた後に併記する | 既定でオフ |
| 状態管理ライブラリは使わない。Context + フック + リポジトリの購読 | mochimono-check と同じ。規模が小さい | Zustand など |
| HashRouter | GitHub Pages のサブパスで 404 にならない | 404.html で振り向ける |
| CI で教材チェック | 人の注意だけに頼らず、PDF・抽出データの混入を機械的に止める | `.gitignore` だけ |
| 解析の問題点・エラー・ログに教材の文を入れない | エラーの画面のスクリーンショットやプルリクエストの説明から漏れない | 問題点に問題文の頭を出す（分かりやすいが漏れる） |

### 8.2 迷った点・確認したい点

回答に合わせて本書を直す。未回答のものは仮の案で設計を進めている。

#### 回答済み（2026-12-17。すべて Claude の推奨どおり）
- **Q1. 科目コードの見分け方と科目名** → 見出しの `GK0x` → ファイル名 → 画面で選ぶ、の順で探す。見つけた科目は冊ごとの結果に出し、違っていれば変えられる。科目名は要件の一覧どおり `src/config/subjects.ts` に持つ（4.3・4.5）。
- **Q2. 右側（答え・解説）の区切り方** → **「正答：」の行で区切り**、同じページの問題に上から順に当てる。左の番号の境目は位置の確認（参考）に使う（4.3・4.4）。当初の案（左の番号の高さで区切る）から変えた。左右の枠の高さがそろっていなくても動き、ずれは検証で分かるため。
- **Q3. 検証に失敗した問題があるときの保存** → 合格した問題だけを保存できる。不合格は保存せず、前に取り込んだ版があればそれを残す（4.5）。
- **Q4. シャッフルしたときの記号のずれ** → 答えた後に、各肢へ「教材ではイ」を小さく添える。シャッフルは既定でオン（5.3 S3）。
- **Q5. 解説の並び** → 正誤 → 選んだ肢 → 正解の肢 → 総合解説 → 残りの肢（2.2・5.3 S3）。
- **Q6. 答える前の「次へ」** → 答える前の下のボタンは［とばす］（記録しない）。とばした問題は結果の画面から解き直せる（2.5・5.3 S3）。
- **Q7. 間違いノートの卒業** → 同じ日の2回連続の正解でも卒業。第3段階でも変えない（日をあけた定着は間隔をあけた復習で見る。2.4）。
- **Q8. 間隔をあけた復習の対象** （一部を Q25 で変えた）→ 一度でも間違えた問題だけ（1・3・7・14・30日。予定日より前の正解では進めない）。当てずっぽうで正解した問題は☆（ブックマーク）で拾う（2.4）。
- **Q9. 模試の時計** → 閉じても止めない（本番と同じ）。途中で「終了して採点」できる（2.6・5.3 S10）。
- **Q10. 模試の選び方** → 6科目から均等（余りは乱数の科目に1問）、科目の中はランダム。難易度の割合はそろえず、未回答の優先もしない。使ってみて足りなければ直す（2.6）。
- **Q11. 今日の目標の「残り問題数」** （一部を Q25 で変えた）→ 未回答の問題数。今日の0時の時点で数え、今日はじめて答えた数を「済」として出す。間違いノートの復習は別に出す（2.4）。
- **Q12. 正答率の数え方** → 科目の一覧と診断は各問題の最新の回答で数える。すべての回答の正答率は診断で参考に出す（2.4）。
- **Q13. 教材が改訂されたとき** → ID が同じなら同じ問題として記録を引き継ぐ。過去の回答は答えたときの正誤のまま残る（4.6）。
- **Q14. テストとサンプル** → 架空の問題は開発・通しのテスト用だけで、本番には出さない。
- **Q15. 取り込みにインターネット接続が要る** → このまま（pdf.js と補助ファイルはプリキャッシュしない。教材は送らない。4.1）。

- **Q16. 問題の追加で Claude が教材を見ること**（2026-12-17） → **会話で見せることを例外として認める**（推奨どおり）。見せてもらった教材は問題の追加のためだけに使い、リポジトリ・コミット・プルリクエスト・Web の検索には写さない。もとにするのは6冊の PDF とは別の、教科書のようなもので、Claude がそこから問題を作る。作った問題は追加問題ファイルにして端末で取り込む（4.8）。
- **Q17. 「自信なし」の印**（2026-12-17。PR 20） → 答える前にも後にも押せる。印を付けた正解は間違いノートと間隔をあけた復習の両方に入れ、正答率は変えない（推奨どおり。2.4）。
- **Q18. 時間がかかった問題**（2026-12-17。PR 21） → しきい値は **60秒**（本番のペースの約1.5倍）。入れるのは**最新の回答が正解の問題だけ**（間違えた問題は間違いノートに入るため）。どちらも推奨どおり（2.4）。
- **Q19. 同じ誤りの繰り返し**（2026-12-17。PR 22） → 数えるのは**間違いノートにある間だけ**（卒業したら外れる。推奨どおり）。同じ肢を2回選んで間違えたら繰り返しとする。出す場所は**演習の答えた直後・問題の詳細・間違いノート・学習診断の4か所**（S2 の対象にも入れる。2.4・5.3）。
- **Q20. 模試の得点の推移**（2026-12-17。PR 23） → 出すのは**模試の準備の画面**（「これまでの結果」の上）。長さの違う模試は**正答率でまとめて1本の線**にし、点の形で長さを見分ける。科目ごとは**直近5回を合わせた正答率**を低い順に並べ、一番低い科目を「弱い科目」とする。どれも推奨どおり（2.6・5.3 S9）。
- **Q21. 問題の検索**（2026-12-17。PR 24） → 入り口は**ホームのヘッダーの虫めがね**。探すのは**問題文・選択肢・解説**（と分類・問題 ID）。結果の行は**問題 ID・分類と当たった箇所の前後**。結果から**［n問を解く］**（多ければ先頭の30問）。どれも推奨どおり（2.2・5.3 S14）。検索は端末の中だけで、探した語は保存しない。
- **Q22. 同じ小分類を続けて解く**（2026-12-17。PR 25） → ボタンは**問題の詳細**だけに置く（演習の答えた後・結果の画面には置かない）。出すのは**同じ小分類のすべて（その問題も含む）を番号の順**に。どちらも推奨どおり（2.5・5.3 S5）。

- **Q23. 1周の見通し**（2026-12-18。PR 26） → ペースは**直近7日**（今日を除き、答えなかった日も数える）に初めて答えた問題の数 ÷ 7。出すのは**ホームの試験までのカードの1行と学習診断**。間に合わないときは**足りない1日あたりの問題数**を出す。どれも推奨どおり（2.4・5.3 S1・S12）。

- **Q24. 解説を初心者向けにする**（2026-12-20） → 2つとも進める。(1) 追加問題の解説は初心者向けに書く（4.8）。(2) 教材の PDF の900問には「やさしい解説」を足す: **会話で問題と解説を Claude に見せることを、Q16 に加えて例外として認める**（やさしい解説を書くためだけに使い、リポジトリなどには写さない）。Claude が書いたものはやさしい解説ファイルにして端末で取り込む（4.9）。出す場所は**解説の一番上**、中身は**やさしい解説・ひとことポイント・用語**。どれも推奨どおり。

- **Q25. 復習の配分**（2026-12-26。PR 28。Q8・Q11 の一部を変える） → 進めてよい。(1) 試験日以降になる復習は、前日に集めず試験の直前に分ける。(2) 一度正解しただけの問題も、2〜3週間後に1回だけ確認する。(3) 今日の目標は、新しい問題を試験の1〜2週間前に解き終える配分にする。日数は試算で Claude が決めた: 仕上げの期間 **10日**（7日より1日の最大が平らになる）・確認 **21日後**（14日後より復習の合計が少ない）・目標は残り日数で割ったときの**2倍まで**（2.4）。どれも `src/config/` の定数で変えられる（2倍までの決まりは `freshDays`）。

- **Q26. 科目を混ぜる・ホームの並び**（2026-12-26。PR 29） → 進めてよい。今日のメニューと「すぐに解く」は科目を混ぜて出す（S2 の「順番どおり」は変えない）。今日のメニューがある日は、「すぐに解く」より上に置く。途中の演習があるときは「続きから」が一番上のまま（要件）。混ぜ方（残りの数に比例）と、復習の問題も混ぜることは Claude が決めた（2.5・5.3 S1）。

- **Q27. 実力の目安**（2026-12-26。PR 30） → 進めてよい。初めて解いたときの正答率を、全体・科目・週ごとに**学習診断**に出す。今の正答率（最新の回答。Q12）は変えない。出す週の数（8週）、「自信なし」の正解を正解に数えること、模試も入れることは Claude が決めた（2.4）。

- **Q28. 5分だけ解く**（2026-12-26。PR 31） → 進めてよい。時間で区切り、復習を優先して出す。ボタンの置き場所（今日のメニューか「すぐに解く」のカード）、時間が来ても解いている問題は最後まで答えられること、閉じていた時間は2分までしか数えないこと、秒読みをしないことは Claude が決めた（2.5・5.3 S1・S3）。

- **Q29. 押し間違いの取り消し**（2026-12-26。PR 32） → 進めてよい。回答を消さずに印で除くこと（追記だけの決まりを守るため）、間違えた直後・次へ進む前だけにすること、正解したときは出さないことは Claude が決めた（2.4・5.3 S3）。正解を見た後に答え直せるので、使うのは押し間違いのときだけ（知らなかった問題に使うと、間違いノートと復習に入らない）。

- **Q30. 弱点の提案に初回の正答率を使う**（2026-12-26。PR 33） → 進めてよい。しきい値（5割）、順番（正答率の低い分野の次、未回答の多い分野の前）、未回答か間違いノートの問題が残っている分野だけにすることは Claude が決めた（2.4）。
- **Q31. 用語カード**（2026-12-26。PR 34） → 進めてよい。1回20語、「覚えた」「まだ」を保存しないこと（記録は回答だけの決まりを守るため）、置き場所（ホームの学習診断の下）は Claude が決めた（4.9・5.3 S15）。使ってみて、覚えていない用語だけを後日また出したくなったら、保存の形から検討する。
- **Q32. 情報セキュリティマネジメント試験も勉強したい**（2026-12-26。PR 35） → 切り替えられるようにする。会話で見せてもらった公開の過去問から傾向だけをつかみ、問題は Claude が作る（利用者の指示）。資格ごとに DB を分けること、科目の分け方、模試の長さと比、科目B も4択にすること、バックアップを資格ごとにすることは Claude が決めた（4.10）。

#### 未回答
- なし

#### 要件の読み方で決めたこと（違えば教えてほしい）
- 「続きから」は、途中のセッションが無いときは「すぐに解く（全科目・未回答から10問）」に置き換える（すきま時間に1問から始められるように）。
- 問題数の選択肢は 10・20・30・すべて。途中でやめても続きから再開できるので、少なめの既定（10問）にする。
- 1回の回答の「選んだ肢」は教材の記号（ア〜エ）で記録する（表示の記号ではない）。
- 模試の「解説は終了後にまとめて出す」は、模試の結果の画面で全問の正誤と解説を順に読めるようにする（解説の並びは演習と同じ）。
- 模試の未回答は不正解として数え、学習記録には入れない（答えていないため）。
- 模試で答えた問題は、演習と同じく学習記録に入れる（正答率・間違いノートに反映）。
- 試験日は設定で入れる（G検定の日程はアプリに持たない）。

### 8.3 見送りの差し替え口

| 見送り | 今の設計で用意しておくこと | 注意 |
|---|---|---|
| 端末間の同期 | リポジトリはインターフェースで、非同期・購読付き（実装を差し替えられる）。回答は UUID 付きの追記だけ（和集合で合わせられる）。ブックマークは消さずに `bookmarked: false` と `updatedAt`（後勝ちで合わせられる）。設定も `updatedAt` を持つ | 同期先に送るのは学習記録だけ（問題は各端末で取り込む）。同期の仕組みはサーバーが要るので、その時点で設計する |
| AI による追加解説 | 解説の表示は `ExplanationList` の1か所。会話で Claude が書いたやさしい解説はファイルで取り込めるようにした（4.9。PR 27） | **教材の中身を外部のサービスに送れない**ため、アプリからクラウドの AI には問題文・解説を渡せない。アプリの中でその場で作る仕組みは、端末の中で動くものに限られる。作る前に相談する |
| 音声読み上げ | 読み上げる文の組み立て（問題文 → 選択肢 → 解説）はドメインかアプリケーション層で、読み上げは `SpeechGateway`（application のインターフェース、実装は Web Speech API） | 端末の中の音声（`SpeechSynthesisVoice.localService` が true）だけを使う（ネットワークの音声は文を外部に送るため） |
