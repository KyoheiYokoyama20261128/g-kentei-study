import { Navigate, Outlet, RouterProvider, ScrollRestoration, createHashRouter } from 'react-router';
import { HomePage } from './ui/pages/HomePage';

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
    children: [
      { index: true, element: <HomePage /> },
      // 見つからない画面（NotFoundPage）は PR 2 で足す。それまではホームに戻す
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
