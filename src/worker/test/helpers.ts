import { env } from 'cloudflare:workers';
import { expect } from 'vitest';
import type { MutationResult, PersonCreate } from '../../shared/api';
import type { Person, Union, UnionChild } from '../../shared/types';
import { createApp } from '../app';
import type { Authenticator } from '../auth';
import { HttpError } from '../errors';

/** Đăng nhập giả lập cho test: header x-test-role = admin | viewer, không có thì chưa đăng nhập. */
const testAuth: Authenticator = async (c, next) => {
  const role = c.req.header('x-test-role');
  if (role !== 'admin' && role !== 'viewer') throw new HttpError(401, 'Chưa đăng nhập');
  c.set('user', { email: `${role}@example.com`, role });
  await next();
};

const app = createApp({ authenticate: testAuth });

export interface RequestOptions {
  role?: 'admin' | 'viewer' | null;
  body?: unknown;
  rawBody?: string;
  headers?: Record<string, string>;
}

export function call(method: string, path: string, opts: RequestOptions = {}) {
  const headers: Record<string, string> = { ...opts.headers };
  const role = opts.role === undefined ? 'admin' : opts.role;
  if (role) headers['x-test-role'] = role;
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
