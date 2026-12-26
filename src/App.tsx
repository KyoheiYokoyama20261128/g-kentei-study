import { useEffect, useState, useSyncExternalStore } from 'react';
import { Outlet, ScrollRestoration, createHashRouter } from 'react-router';
// react-router/dom の RouterProvider は react-dom の flushSync を使える（間違いノートのタブを押した瞬間に切り替える。NotebookPage）
import { RouterProvider } from 'react-router/dom';
import type { ServicesByCertification } from './composition';
import { CERTIFICATIONS } from './config/certifications';
import { DataVersionScreen } from './ui/components/DataVersionScreen';
import { HomePage } from './ui/pages/HomePage';
import { NotebookPage } from './ui/pages/NotebookPage';
import { NotFoundPage } from './ui/pages/NotFoundPage';
import { QuestionDetailPage } from './ui/pages/QuestionDetailPage';
import { QuizPage } from './ui/pages/QuizPage';
import { QuizResultPage } from './ui/pages/QuizResultPage';
import { QuizSetupPage } from './ui/pages/QuizSetupPage';
import { SearchPage } from './ui/pages/SearchPage';
import { useFontSizeSetting } from './ui/hooks/useFontSizeSetting';
import { ServiceProvider, useServices } from './ui/ServiceContext';

function RootLayout() {
  const { dataVersion } = useServices();
  // 設定の文字の大きさを html の data-font-size に反映する（tokens.css。design.md 5.4）
  useFontSizeSetting();
  // ほかのタブが新しい版で保存データを開いたら、この画面では読み書きせずに再読み込みを促す（design.md 3.4）
  const superseded = useSyncExternalStore(
    (listener) => dataVersion.subscribe(listener),
    () => dataVersion.isSuperseded(),
  );
  if (superseded) return <DataVersionScreen />;
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  );
}

// 毎日使う画面は最初に読み込み、取り込み・設定の画面は開いたときに読み込む（design.md 5.1。
// 起動を軽くする。PWA のプリキャッシュに入るのでオフラインでも開ける。pdf.js は「PDF を選ぶ」の後に読み込む）
const importPage = () => import('./ui/pages/ImportPage');
const settingsPage = () => import('./ui/pages/SettingsPage');
// 模試（第3段階）も開いたときに読み込む（design.md 5.1）
const mockExamSetupPage = () => import('./ui/pages/MockExamSetupPage');
const mockExamPage = () => import('./ui/pages/MockExamPage');
const mockExamResultPage = () => import('./ui/pages/MockExamResultPage');
// 学習診断（第3段階）も開いたときに読み込む
const statsPage = () => import('./ui/pages/StatsPage');
// 用語カード（PR 34）も開いたときに読み込む
const termsPage = () => import('./ui/pages/TermsPage');
// 学習カレンダー（PR 19）も開いたときに読み込む
const calendarPage = () => import('./ui/pages/CalendarPage');

// GitHub Pages のサブパスで 404 にならないよう HashRouter（#/quiz など。画面の一覧は design.md 5.1）
const router = createHashRouter([
  {
    element: <RootLayout />,
    errorElement: <NotFoundPage />,
    // 取り込み・設定・模試・学習診断の画面を直接開いた（再読み込みした）ときの、最初の読み込みの間の表示
    hydrateFallbackElement: <div className="page" aria-busy="true" />,
    children: [
      { index: true, element: <HomePage /> },
      // 毎日使う画面（出題条件・演習・結果・問題の詳細・間違いノート）は最初に読み込む（design.md 5.1）
      { path: '/quiz/new', element: <QuizSetupPage /> },
      { path: '/quiz', element: <QuizPage /> },
      { path: '/quiz/result/:id', element: <QuizResultPage /> },
      { path: '/questions/:id', element: <QuestionDetailPage /> },
      { path: '/notebook', element: <NotebookPage /> },
      { path: '/search', element: <SearchPage /> },
      { path: '/import', lazy: async () => ({ Component: (await importPage()).ImportPage }) },
      { path: '/settings', lazy: async () => ({ Component: (await settingsPage()).SettingsPage }) },
      { path: '/exam', lazy: async () => ({ Component: (await mockExamSetupPage()).MockExamSetupPage }) },
      { path: '/exam/run', lazy: async () => ({ Component: (await mockExamPage()).MockExamPage }) },
      { path: '/exam/result/:id', lazy: async () => ({ Component: (await mockExamResultPage()).MockExamResultPage }) },
      { path: '/stats', lazy: async () => ({ Component: (await statsPage()).StatsPage }) },
      { path: '/terms', lazy: async () => ({ Component: (await termsPage()).TermsPage }) },
      { path: '/calendar', lazy: async () => ({ Component: (await calendarPage()).CalendarPage }) },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

/**
 * 選んでいる資格のサービスを配る（PR 35）。切り替えたら key で画面をすべて作り直す（前の資格の途中の入力・読み込みを残さない）。
 * 切り替えるのはホームだけなので、切り替えた後もホームに居る
 */
export function App({ services }: { services: ServicesByCertification }) {
  const [certification, setCertification] = useState(services.initial);
  useEffect(() => services.onSwitch(setCertification), [services]);
  useEffect(() => {
    document.title = CERTIFICATIONS[certification].title;
  }, [certification]);
  return (
    <ServiceProvider key={certification} services={services.of(certification)}>
      <RouterProvider router={router} />
    </ServiceProvider>
  );
}
