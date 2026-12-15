import { QueryClient } from '@tanstack/react-query';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type MeResponse, type TreeData } from '../../shared/api';
import { person } from '../../shared/test-data';
import { apiFetch } from '../api';
import { meQueryKey } from '../auth';
import { treeQuery, treeQueryKey } from '../queries';
import { openKeyValueStore, type KeyValueStore } from './kv-store';
import { isOffline, reportServerReachable } from './network';
import { loadSnapshot, persistQueries, restoreSnapshot } from './persist';

const admin: MeResponse = { user: { email: 'a@example.com', name: 'A', image: null, role: 'admin' } };
const tree = (version: number, names = ['A']): TreeData => ({
  version,
  persons: names.map((id) => person(id)),
  unions: [],
  children: [],
  settings: DEFAULT_SETTINGS,
});

let store: KeyValueStore;
let client: QueryClient;
beforeEach(() => {
  store = openKeyValueStore('test', new IDBFactory());
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe('openKeyValueStore', () => {
  it('ghi nhiều khóa, đọc lại, xóa sạch', async () => {
    expect(await store.get('x')).toBeUndefined();
    await store.setMany({ x: { a: 1 }, y: [1, 2] });
    expect(await store.get('x')).toEqual({ a: 1 });
    expect(await store.get('y')).toEqual([1, 2]);
    await store.clear();
    expect(await store.get('x')).toBeUndefined();
  });
});

describe('persistQueries / loadSnapshot', () => {
  /** Đặt dữ liệu như khi tải xong từ máy chủ rồi ghi ngay xuống máy. */
  async function save(persister: ReturnType<typeof persistQueries>) {
    persister.flush();
    await persister.idle();
  }

  it('lưu người dùng và cây, mở lại được kèm thời điểm xác nhận', async () => {
    const persister = persistQueries(client, store);
    client.setQueryData(meQueryKey, admin, { updatedAt: 1000 });
    client.setQueryData(treeQueryKey, tree(5), { updatedAt: 2000 });
    await save(persister);

    const snap = await loadSnapshot(store);
    expect(snap).toEqual({ me: admin, meSavedAt: 1000, tree: tree(5), treeSavedAt: 2000 });

    const fresh = new QueryClient();
    restoreSnapshot(fresh, snap!);
    expect(fresh.getQueryData(treeQueryKey)).toEqual(tree(5));
    expect(fresh.getQueryState(treeQueryKey)?.dataUpdatedAt).toBe(2000);
    expect(fresh.getQueryData(meQueryKey)).toEqual(admin);
    persister.stop();
  });

  it('chỉ ghi lại cả cây khi dữ liệu đổi; máy chủ xác nhận (304) thì chỉ ghi meta', async () => {
    const spy = vi.spyOn(store, 'setMany');
    const persister = persistQueries(client, store);
    client.setQueryData(meQueryKey, admin);
    const t = tree(5);
    client.setQueryData(treeQueryKey, t, { updatedAt: 2000 });
    await save(persister);
    expect(Object.keys(spy.mock.calls.at(-1)![0]).sort()).toEqual(['meta', 'tree']);

    // Cùng một bản (như khi nhận 304): chỉ cập nhật thời điểm
    client.setQueryData(treeQueryKey, t, { updatedAt: 3000 });
    await save(persister);
    expect(Object.keys(spy.mock.calls.at(-1)![0])).toEqual(['meta']);
    expect((await loadSnapshot(store))?.treeSavedAt).toBe(3000);

    // Sửa dữ liệu: bản mới
    client.setQueryData(treeQueryKey, tree(6, ['A', 'B']), { updatedAt: 4000 });
    await save(persister);
    expect((await loadSnapshot(store))?.tree?.persons).toHaveLength(2);
    persister.stop();
  });

  it.each([
    ['đăng xuất / hết phiên', { user: null }],
    ['bị bỏ quyền', { user: { ...admin.user!, role: null } }],
  ] as const)('%s thì xóa sạch bản lưu', async (_label, me) => {
    const persister = persistQueries(client, store);
    client.setQueryData(meQueryKey, admin);
    client.setQueryData(treeQueryKey, tree(5));
    await save(persister);
    expect(await loadSnapshot(store)).not.toBeNull();

    client.setQueryData(meQueryKey, me);
    await persister.idle();
    expect(await loadSnapshot(store)).toBeNull();
    expect(await store.get('tree')).toBeUndefined();
    persister.stop();
  });

  it('bỏ qua cây không khớp phiên bản ghi trong meta', async () => {
    const persister = persistQueries(client, store);
    client.setQueryData(meQueryKey, admin);
    client.setQueryData(treeQueryKey, tree(5));
    await save(persister);
    await store.setMany({ tree: tree(4) });
    const snap = await loadSnapshot(store);
    expect(snap?.me).toEqual(admin);
    expect(snap?.tree).toBeNull();
    persister.stop();
  });
});

describe('tải cây với If-None-Match', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    reportServerReachable(true);
  });

  it('đã có bản lưu: gửi phiên bản, 304 thì giữ nguyên bản đang có', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const etag = (init?.headers as Record<string, string> | undefined)?.['if-none-match'];
      return etag === '"v5"' ? new Response(null, { status: 304 }) : Response.json(tree(6));
    });
    vi.stubGlobal('fetch', fetchMock);

    const current = tree(5);
    client.setQueryData(treeQueryKey, current, { updatedAt: 1 });
    const result = await client.fetchQuery({ ...treeQuery, staleTime: 0 });
    expect(result).toBe(current);
    expect(fetchMock).toHaveBeenCalledWith('/api/tree', { headers: { 'if-none-match': '"v5"' } });
    expect(client.getQueryState(treeQueryKey)!.dataUpdatedAt).toBeGreaterThan(1);
  });

  it('chưa có bản nào: tải bình thường', async () => {
    const fetchMock = vi.fn(async () => Response.json(tree(6)));
    vi.stubGlobal('fetch', fetchMock);
    expect(await client.fetchQuery(treeQuery)).toEqual(tree(6));
    expect(fetchMock).toHaveBeenCalledWith('/api/tree', { headers: undefined });
  });

  it('không tới được máy chủ thì coi là đang offline, gọi được lại thì hết', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(apiFetch('/me')).rejects.toMatchObject({ status: 0 });
    expect(isOffline()).toBe(true);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ user: null })),
    );
    await apiFetch('/me');
    expect(isOffline()).toBe(false);
  });
});
