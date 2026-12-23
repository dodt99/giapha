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
        <div className="mx-auto mb-5 max-w-2xl">
          <OfflineEditNotice />
        </div>
      )}
      {children}
    </>
  );
}

export function OfflineEditNotice() {
  return (
    <div role="status" className="rounded-xl bg-amber-100 px-4 py-3 text-amber-950">
      Đang không có mạng nên chưa lưu được. Phần bạn đang nhập vẫn giữ nguyên trên màn hình, có mạng lại thì bấm lưu.
    </div>
  );
}
