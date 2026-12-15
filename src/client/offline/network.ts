import { useSyncExternalStore } from 'react';

/**
 * Trạng thái mạng: trình duyệt báo mất mạng, hoặc lần gọi API gần nhất không tới
 * được máy chủ (có wifi nhưng không ra được internet).
 */
let serverUnreachable = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** apiFetch báo sau mỗi lần gọi: có nhận được phản hồi từ máy chủ hay không. */
export function reportServerReachable(reachable: boolean): void {
  if (serverUnreachable === !reachable) return;
  serverUnreachable = !reachable;
  emit();
}

export function isOffline(): boolean {
  return serverUnreachable || (typeof navigator !== 'undefined' && navigator.onLine === false);
}

function onBrowserOnline() {
  // Có mạng lại: coi như tới được máy chủ, lần gọi kế tiếp sẽ xác nhận
  serverUnreachable = false;
  emit();
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) {
    window.addEventListener('online', onBrowserOnline);
    window.addEventListener('offline', emit);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener('online', onBrowserOnline);
      window.removeEventListener('offline', emit);
    }
  };
}

/** true khi đang không có mạng hoặc không tới được máy chủ. */
export function useOffline(): boolean {
  return useSyncExternalStore(subscribe, isOffline, () => false);
}
