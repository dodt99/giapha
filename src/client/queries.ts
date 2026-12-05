import { useQuery } from '@tanstack/react-query';
import type { InviteList, TreeData } from '../shared/api';
import { apiFetch } from './api';

export const treeQueryKey = ['tree'] as const;
export const invitesQueryKey = ['invites'] as const;

/** Toàn bộ gia phả. Trình duyệt tự hỏi lại bằng ETag nên tải lại rất nhẹ khi dữ liệu chưa đổi. */
export function useTree() {
  return useQuery({ queryKey: treeQueryKey, queryFn: () => apiFetch<TreeData>('/tree') });
}

export function useInvites() {
  return useQuery({ queryKey: invitesQueryKey, queryFn: () => apiFetch<InviteList>('/invites') });
}
