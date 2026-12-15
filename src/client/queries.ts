import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { treeEtag, type InviteList, type MutationResult, type TreeData } from '../shared/api';
import { applyTreeChanges } from '../shared/tree-changes';
import { buildTreeIndex } from '../shared/tree-index';
import { apiFetch, apiFetchIfChanged, type ApiRequest } from './api';

export const treeQueryKey = ['tree'] as const;
export const invitesQueryKey = ['invites'] as const;

/**
 * Toàn bộ gia phả. Đã có bản trong máy (kể cả bản lưu offline) thì hỏi lại máy chủ
 * bằng phiên bản (If-None-Match): chưa có gì mới thì máy chủ chỉ trả 304.
 */
export const treeQuery = queryOptions({
  queryKey: treeQueryKey,
  queryFn: async ({ client }): Promise<TreeData> => {
    const current = client.getQueryData<TreeData>(treeQueryKey);
    const fresh = await apiFetchIfChanged<TreeData>('/tree', current && treeEtag(current.version));
    if (fresh) return fresh;
    if (!current) throw new Error('Máy chủ trả 304 khi chưa có dữ liệu');
    return current;
  },
  staleTime: 60_000,
});

export function useTree() {
  return useQuery(treeQuery);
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
