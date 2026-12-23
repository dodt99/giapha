import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { ApiRequestError } from './api';
import { meQueryKey } from './auth';
import { ConfirmProvider } from './components/ConfirmProvider';
import { UpdatePrompt } from './components/UpdatePrompt';
import './index.css';
import { openKeyValueStore } from './offline/kv-store';
import { loadSnapshot, persistQueries, restoreSnapshot } from './offline/persist';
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
    mutations: {
      // Không có mạng thì báo lỗi ngay (form giữ nguyên), không xếp hàng chờ gửi sau
      networkMode: 'always',
    },
  },
});

/** Mở bản lưu trên máy; trình duyệt chặn IndexedDB (chế độ riêng tư…) hoặc quá chậm thì bỏ qua. */
async function startOffline() {
  try {
    const store = openKeyValueStore();
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));
    const snapshot = await Promise.race([loadSnapshot(store), timeout]);
    if (snapshot) restoreSnapshot(queryClient, snapshot);
    const persister = persistQueries(queryClient, store);
    // Rời trang hoặc chuyển sang app khác: ghi ngay phần còn chờ
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') persister.flush();
    });
  } catch (err) {
    console.warn('Không dùng được bộ nhớ offline', err);
  }
}

await startOffline();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ConfirmProvider>
        <RouterProvider router={router} />
      </ConfirmProvider>
      <UpdatePrompt />
    </QueryClientProvider>
  </StrictMode>,
);
