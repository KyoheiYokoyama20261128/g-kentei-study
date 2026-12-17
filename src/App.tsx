import { Outlet, RouterProvider, ScrollRestoration, createHashRouter } from 'react-router';
import { HomePage } from './ui/pages/HomePage';
import { NotFoundPage } from './ui/pages/NotFoundPage';

function RootLayout() {
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  );
}

// GitHub Pages のサブパスで 404 にならないよう HashRouter（#/quiz など。画面の一覧は design.md 5.1）
const router = createHashRouter([
  {
    element: <RootLayout />,
    errorElement: <NotFoundPage />,
    // 画面を直接開いた（再読み込みした）ときの、最初の読み込みの間の表示（lazy の画面を足したときに使う）
    hydrateFallbackElement: <div className="page" aria-busy="true" />,
    children: [
      { index: true, element: <HomePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
