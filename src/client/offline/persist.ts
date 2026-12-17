import type { QueryClient } from '@tanstack/react-query';
import type { MeResponse, TreeData } from '../../shared/api';
import { meQueryKey } from '../auth';
import { treeQueryKey } from '../queries';
import type { KeyValueStore } from './kv-store';

/**
 * Giữ bản gia phả trên máy (IndexedDB) để mở app là thấy ngay, và xem được khi
 * không có mạng.
 *
 * - Khóa `tree`: toàn bộ TreeData, chỉ ghi lại khi dữ liệu đổi.
 * - Khóa `meta`: người đang đăng nhập, phiên bản cây và lần cuối xác nhận với máy chủ.
 *
 * Đăng xuất, hết phiên hoặc tài khoản bị xóa (máy chủ trả `user` null) thì xóa sạch.
 */

/** 2: đổi đăng nhập Google sang tên đăng nhập (MeResponse đổi dạng), bỏ bản lưu cũ. */
const FORMAT = 2;

interface OfflineMeta {
  format: number;
  me: MeResponse;
  meSavedAt: number;
  /** Phiên bản của bản cây trong khóa `tree` (kiểm tra hai khóa khớp nhau). */
  treeVersion: number | null;
  /** Lần cuối máy chủ xác nhận bản cây này là mới nhất (ms). */
  treeSavedAt: number | null;
}

export interface OfflineSnapshot {
  me: MeResponse;
  meSavedAt: number;
  tree: TreeData | null;
  treeSavedAt: number | null;
}

const canSee = (me: MeResponse | undefined): boolean => Boolean(me?.user?.role);

export async function loadSnapshot(store: KeyValueStore): Promise<OfflineSnapshot | null> {
  const meta = await store.get<OfflineMeta>('meta');
  if (!meta || meta.format !== FORMAT || !canSee(meta.me)) return null;
  const tree = meta.treeVersion === null ? undefined : await store.get<TreeData>('tree');
  const treeOk = tree !== undefined && tree.version === meta.treeVersion;
  return {
    me: meta.me,
    meSavedAt: meta.meSavedAt,
    tree: treeOk ? tree : null,
    treeSavedAt: treeOk ? meta.treeSavedAt : null,
  };
}

/** Đưa bản đã lưu vào bộ nhớ của React Query; thời điểm lưu giữ nguyên để app vẫn hỏi lại máy chủ. */
export function restoreSnapshot(queryClient: QueryClient, snapshot: OfflineSnapshot): void {
  queryClient.setQueryData(meQueryKey, snapshot.me, { updatedAt: snapshot.meSavedAt });
  if (snapshot.tree) queryClient.setQueryData(treeQueryKey, snapshot.tree, { updatedAt: snapshot.treeSavedAt ?? 0 });
}

export interface Persister {
  /** Ghi ngay phần đang chờ (khi người dùng rời trang). */
  flush(): void;
  stop(): void;
  /** Chờ các lần ghi đang chạy xong (dùng trong test). */
  idle(): Promise<void>;
}

/** Theo dõi dữ liệu `me` và `tree` trong React Query, ghi xuống máy sau mỗi lần đổi. */
export function persistQueries(queryClient: QueryClient, store: KeyValueStore, delayMs = 800): Persister {
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Bản cây đã ghi lần trước: chỉ ghi lại khi khác (ghi cả cây tốn hơn ghi meta). */
  let writtenTree: TreeData | undefined;
  let queue: Promise<void> = Promise.resolve();

  const enqueue = (job: () => Promise<void>) => {
    queue = queue.then(job).catch((err: unknown) => {
      writtenTree = undefined;
      console.warn('Không lưu được dữ liệu offline', err);
    });
  };

  function wipe() {
    clearTimeout(timer);
    timer = undefined;
    writtenTree = undefined;
    enqueue(() => store.clear());
  }

  function flush() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;

    const meState = queryClient.getQueryState<MeResponse>(meQueryKey);
    if (!meState?.data || !canSee(meState.data)) return;
    const treeState = queryClient.getQueryState<TreeData>(treeQueryKey);
    const tree = treeState?.data;

    const meta: OfflineMeta = {
      format: FORMAT,
      me: meState.data,
      meSavedAt: meState.dataUpdatedAt,
      treeVersion: tree ? tree.version : null,
      treeSavedAt: tree ? treeState.dataUpdatedAt : null,
    };
    const entries: Record<string, unknown> = { meta };
    if (tree && tree !== writtenTree) entries.tree = tree;
    writtenTree = tree;
    enqueue(() => store.setMany(entries));
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(flush, delayMs);
  }

  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success') return;
    const key = event.query.queryKey[0];
    if (key === meQueryKey[0]) {
      if (canSee(event.query.state.data as MeResponse | undefined)) schedule();
      else wipe();
    } else if (key === treeQueryKey[0]) {
      schedule();
    }
  });

  return {
    flush,
    stop() {
      unsubscribe();
      clearTimeout(timer);
    },
    idle: () => queue,
  };
}
