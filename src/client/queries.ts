import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { InviteList, MutationResult, TreeData } from '../shared/api';
import { applyTreeChanges } from '../shared/tree-changes';
import { buildTreeIndex } from '../shared/tree-index';
import { apiFetch, type ApiRequest } from './api';

export const treeQueryKey = ['tree'] as const;
export const invitesQueryKey = ['invites'] as const;

/** Toàn bộ gia phả. Trình duyệt tự hỏi lại bằng ETag nên tải lại rất nhẹ khi dữ liệu chưa đổi. */
export function useTree() {
  return useQuery({ queryKey: treeQueryKey, queryFn: () => apiFetch<TreeData>('/tree'), staleTime: 60_000 });
}

/** Gia phả kèm chỉ mục tra cứu (vợ/chồng, con, cha mẹ, đời…), tính lại khi dữ liệu đổi. */
export function useTreeIndex() {
  const tree = useTree();
  const index = useMemo(() => (tree.data ? buildTreeIndex(tree.data) : undefined), [tree.data]);
  return { ...tree, index };
}

export function useInvites() {
  return useQuery({ queryKey: invitesQueryKey, queryFn: () => apiFetch<InviteList>('/invites') });
}

/**
 * Thao tác ghi dữ liệu gia phả. Thành công thì áp ngay các thay đổi vào bản đã
 * tải, khỏi tải lại cả cây (tiết kiệm hạn mức đọc D1). Nếu trong lúc đó đã có
 * thay đổi khác (phiên bản nhảy quá 1) thì tải lại toàn bộ.
 */
export function useTreeMutation<TVars, TData>(
  request: (vars: TVars) => { path: string } & ApiRequest,
  options: {
    /** Chạy ngay trước khi cập nhật dữ liệu, ví dụ rời trang của người vừa bị xóa. */
    beforeApply?: (result: MutationResult<TData>, vars: TVars) => void;
  } = {},
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: TVars) => {
      const { path, ...init } = request(vars);
      return apiFetch<MutationResult<TData>>(path, init);
    },
    onSuccess: (result, vars) => {
      options.beforeApply?.(result, vars);
      let applied = false;
      queryClient.setQueryData<TreeData>(treeQueryKey, (old) => {
        if (!old || old.version + 1 !== result.version) return old;
        applied = true;
        return applyTreeChanges(old, result.version, result.changes);
      });
      if (!applied) return queryClient.invalidateQueries({ queryKey: treeQueryKey });
    },
  });
}
