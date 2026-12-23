import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from './ui';

/** App để mở lâu (ví dụ đã cài lên màn hình chính) thì cứ mỗi giờ hỏi xem có bản mới chưa. */
const UPDATE_CHECK_MS = 60 * 60 * 1000;

/**
 * Đăng ký service worker (lưu sẵn phần khung app để mở được khi không có mạng)
 * và hỏi người dùng trước khi chuyển sang bản mới, để không mất phần đang nhập dở.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      setInterval(() => {
        if (!registration.installing && navigator.onLine) registration.update().catch(() => undefined);
      }, UPDATE_CHECK_MS);
    },
  });

  if (!needRefresh && !offlineReady) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-50 flex justify-center p-3 sm:bottom-0 sm:justify-end sm:p-5">
      <div
        role="status"
        className="pointer-events-auto w-full max-w-sm animate-rise space-y-3 rounded-2xl bg-white p-5 shadow-xl ring-1 ring-stone-950/8"
      >
        {needRefresh ? (
          <>
            <p>
              <span className="font-medium">Đã có phiên bản mới của app.</span> Nếu đang nhập dở, hãy lưu xong rồi mới
              cập nhật.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="quiet" size="sm" onClick={() => setNeedRefresh(false)}>
                Để sau
              </Button>
              <Button size="sm" onClick={() => void updateServiceWorker(true)}>Cập nhật</Button>
            </div>
          </>
        ) : (
          <>
            <p>App đã sẵn sàng: lần sau không có mạng vẫn mở được để xem gia phả.</p>
            <div className="flex justify-end">
              <Button variant="secondary" size="sm" onClick={() => setOfflineReady(false)}>
                Đóng
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
