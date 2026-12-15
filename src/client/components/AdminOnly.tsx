import type { ReactNode } from 'react';
import { useCurrentUser } from '../auth';
import { useOffline } from '../offline/network';
import { ErrorBox } from './ui';

/** Trang chỉ dành cho admin (form sửa dữ liệu). Mất mạng giữa chừng vẫn giữ nguyên phần đang nhập. */
export function AdminOnly({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  const offline = useOffline();
  if (user.role !== 'admin') return <ErrorBox>Chỉ admin mới làm được việc này.</ErrorBox>;
  return (
    <>
      {offline && (
        <div className="mb-4">
          <OfflineEditNotice />
        </div>
      )}
      {children}
    </>
  );
}

export function OfflineEditNotice() {
  return (
    <div role="status" className="rounded-lg bg-amber-50 px-4 py-3 text-amber-900 ring-1 ring-inset ring-amber-200">
      Đang không có mạng nên chưa lưu được. Phần bạn đang nhập vẫn giữ nguyên trên màn hình, có mạng lại thì bấm lưu.
    </div>
  );
}
