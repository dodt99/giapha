import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { ApiRequestError } from './api';
import { meQueryKey } from './auth';
import './index.css';
import { router } from './router';

/** Hết phiên hoặc bị bỏ quyền giữa chừng: hỏi lại /api/me để hiện trang đăng nhập phù hợp. */
function recheckLogin(err: unknown) {
  if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
    void queryClient.invalidateQueries({ queryKey: meQueryKey });
  }
}

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: recheckLogin }),
  mutationCache: new MutationCache({ onError: recheckLogin }),
  defaultOptions: {
    queries: {
      // Lỗi 4xx (chưa đăng nhập, không có quyền…) thử lại cũng vô ích
      retry: (count, err) => !(err instanceof ApiRequestError && err.status >= 400 && err.status < 500) && count < 2,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
