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

export interface CurrentUser {
  email: string;
  name: string;
  image: string | null;
  role: Role;
}

/** Người dùng đã đăng nhập và được mời; Layout cung cấp cho các trang bên trong. */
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

/** Chuyển sang trang chọn tài khoản Google; xong quay về `returnTo`, lỗi quay về trang chủ kèm ?error=. */
export async function signInWithGoogle(returnTo: string): Promise<void> {
  const { url } = await apiFetch<{ url: string }>('/auth/sign-in/social', {
    method: 'POST',
    body: { provider: 'google', callbackURL: returnTo, errorCallbackURL: '/' },
  });
  window.location.assign(url);
}

/** Đăng xuất rồi xóa dữ liệu đã tải để hiện ngay trang đăng nhập (bản lưu offline cũng bị xóa theo). */
export async function signOut(queryClient: QueryClient): Promise<void> {
  await apiFetch('/auth/sign-out', { method: 'POST', body: {} });
  queryClient.setQueryData<MeResponse>(meQueryKey, { user: null });
  queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== meQueryKey[0] });
}
