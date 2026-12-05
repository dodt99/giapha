import { env } from 'cloudflare:workers';
import { expect } from 'vitest';
import type { MutationResult, PersonCreate } from '../../shared/api';
import type { Person, Union, UnionChild } from '../../shared/types';
import { createApp } from '../app';
import type { AuthProvider } from '../auth';

/** Admin gốc (ADMIN_EMAIL trong vitest.config.ts) và người xem được mời sẵn (test/setup.ts). */
export const ADMIN_EMAIL = 'admin@example.com';
export const VIEWER_EMAIL = 'viewer@example.com';

/**
 * Đăng nhập giả lập: header x-test-email là email của phiên đăng nhập. Vai trò
 * vẫn tính thật từ ADMIN_EMAIL và bảng invites.
 */
const testAuth: AuthProvider = {
  isConfigured: () => true,
  handle: async (c) => c.json({ error: 'không dùng trong test' }, 404),
  getSessionUser: async (c) => {
    const email = c.req.header('x-test-email');
    return email ? { email, name: email.split('@')[0]!, image: null } : null;
  },
};

const app = createApp({ auth: testAuth });

export interface RequestOptions {
  /** Đăng nhập với vai trò có sẵn; null là chưa đăng nhập. Mặc định admin. */
  role?: 'admin' | 'viewer' | null;
  /** Đăng nhập bằng một email bất kỳ (bỏ qua `role`). */
  as?: string;
  body?: unknown;
  rawBody?: string;
  headers?: Record<string, string>;
}

export function call(method: string, path: string, opts: RequestOptions = {}) {
  const headers: Record<string, string> = { ...opts.headers };
  const role = opts.role === undefined ? 'admin' : opts.role;
  const email = opts.as ?? (role === 'admin' ? ADMIN_EMAIL : role === 'viewer' ? VIEWER_EMAIL : null);
  if (email) headers['x-test-email'] = email;
  let body: string | undefined = opts.rawBody;
  if (opts.body !== undefined) body = JSON.stringify(opts.body);
  if (body !== undefined) headers['content-type'] = 'application/json';
  return app.request(`/api${path}`, { method, headers, body }, env);
}

/** Gọi API và kiểm tra mã trạng thái, trả về JSON. */
export async function expectJson<T = unknown>(res: Response | Promise<Response>, status: number): Promise<T> {
  const r = await res;
  const json = await r.json();
  expect(r.status, JSON.stringify(json)).toBe(status);
  return json as T;
}

export async function addPerson(fullName: string, extra: Partial<PersonCreate> = {}): Promise<Person> {
  const body = { fullName, gender: 'male', living: 'unknown', ...extra };
  return (await expectJson<MutationResult<Person>>(call('POST', '/persons', { body }), 201)).data;
}

export async function marry(partner1Id: string, partner2Id: string | null, extra: object = {}): Promise<Union> {
  const body = { partner1Id, partner2Id, ...extra };
  return (await expectJson<MutationResult<Union>>(call('POST', '/unions', { body }), 201)).data;
}

export async function addChild(unionId: string, childId: string, extra: object = {}): Promise<UnionChild> {
  const body = { childId, ...extra };
  return (await expectJson<MutationResult<UnionChild>>(call('POST', `/unions/${unionId}/children`, { body }), 201))
    .data;
}
