import { useQuery, type QueryClient } from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import type { MeResponse, Role } from '../shared/api';
import { apiFetch } from './api';
import { useOffline } from './offline/network';

export const meQueryKey = ['me'] as const;

/** Ai đang đăng nhập (null nếu chưa đăng nhập). */
export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: () => apiFetch<MeResponse>('/me'),
    staleTime: 60_000,
  });
}

export type CurrentUser = NonNullable<MeResponse['user']>;

export const ROLE_LABELS: Record<Role, string> = { viewer: 'Chỉ xem', admin: 'Quản trị (sửa được)' };

/** Người dùng đã đăng nhập; Layout cung cấp cho các trang bên trong. */
export const CurrentUserContext = createContext<CurrentUser | null>(null);

export function useCurrentUser(): CurrentUser {
  const user = useContext(CurrentUserContext);
  if (!user) throw new Error('useCurrentUser chỉ dùng bên trong Layout sau khi đã đăng nhập');
  return user;
}

/**
 * Hiện các nút sửa dữ liệu hay không: chỉ admin, và chỉ khi đang có mạng
 * (không có mạng thì không lưu được, tránh nhập xong mới báo lỗi).
 */
export function useCanEdit(): boolean {
  const user = useCurrentUser();
  const offline = useOffline();
  return user.role === 'admin' && !offline;
}

/**
 * Đăng nhập bằng tên đăng nhập và mật khẩu (máy chủ đặt cookie phiên), rồi tải
 * lại người đang đăng nhập: Layout tự chuyển từ trang đăng nhập sang đúng trang đang mở.
 */
export async function signIn(queryClient: QueryClient, username: string, password: string): Promise<void> {
  await apiFetch('/auth/sign-in/username', { method: 'POST', body: { username: username.trim(), password } });
  await queryClient.invalidateQueries({ queryKey: meQueryKey });
}

/** Đổi mật khẩu của chính mình; các máy khác đang đăng nhập tài khoản này bị đăng xuất. */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await apiFetch('/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword, revokeOtherSessions: true },
  });
}

/** Đăng xuất rồi xóa dữ liệu đã tải để hiện ngay trang đăng nhập (bản lưu offline cũng bị xóa theo). */
export async function signOut(queryClient: QueryClient): Promise<void> {
  await apiFetch('/auth/sign-out', { method: 'POST', body: {} });
  queryClient.setQueryData<MeResponse>(meQueryKey, { user: null });
  queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== meQueryKey[0] });
}
