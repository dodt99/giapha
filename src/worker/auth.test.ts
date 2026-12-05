/**
 * Kiểm tra Better Auth thật (không giả lập) bên trong Worker: đọc phiên từ
 * cookie đã ký, phân quyền theo lời mời, chuyển hướng sang Google, và chặn tạo
 * tài khoản cho email chưa được mời.
 */
import { env, exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import type { MeResponse } from '../shared/api';
import { createAuth, NOT_INVITED_ERROR } from './auth/better-auth';
import { createDb } from './db/client';

const ORIGIN = 'http://localhost';

/** Ký giá trị cookie giống better-call: `token.base64(HMAC-SHA256)`. */
async function signCookie(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return encodeURIComponent(`${value}.${btoa(String.fromCharCode(...new Uint8Array(sig)))}`);
}

/** Tạo sẵn người dùng + phiên trong D1 như sau khi đăng nhập Google, trả về header Cookie. */
async function signIn(email: string, opts: { expiresIn?: number } = {}): Promise<string> {
  const now = Date.now();
  const userId = crypto.randomUUID();
  const token = crypto.randomUUID().replaceAll('-', '');
  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO auth_user (id, name, email, email_verified, image, created_at, updated_at) VALUES (?, ?, ?, 1, NULL, ?, ?)',
    ).bind(userId, 'Người thử', email, now, now),
    env.DB.prepare(
      'INSERT INTO auth_session (id, expires_at, token, user_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(crypto.randomUUID(), now + (opts.expiresIn ?? 3_600_000), token, userId, now, now),
  ]);
  return `better-auth.session_token=${await signCookie(token, env.BETTER_AUTH_SECRET)}`;
}

const get = (path: string, cookie?: string) =>
  exports.default.fetch(`${ORIGIN}/api${path}`, { headers: cookie ? { cookie } : {} });

describe('Better Auth trong Worker', () => {
  it('phiên hợp lệ của người được mời: /api/me trả vai trò, đọc được dữ liệu', async () => {
    const cookie = await signIn('viewer@example.com');
    const me = await get('/me', cookie);
    expect(me.status).toBe(200);
    expect(await me.json<MeResponse>()).toEqual({
      user: { email: 'viewer@example.com', name: 'Người thử', image: null, role: 'viewer' },
    });
    expect((await get('/tree', cookie)).status).toBe(200);
    expect((await get('/audit', cookie)).status).toBe(403);
  });

  it('admin gốc (ADMIN_EMAIL) có quyền admin', async () => {
    const cookie = await signIn('admin@example.com');
    expect((await get('/audit', cookie)).status).toBe(200);
  });

  it('đã có phiên nhưng email bị gỡ khỏi danh sách mời → /api/me role null, dữ liệu 403', async () => {
    const cookie = await signIn('cu@example.com');
    const me = await get('/me', cookie);
    expect((await me.json<MeResponse>()).user).toMatchObject({ email: 'cu@example.com', role: null });
    expect((await get('/tree', cookie)).status).toBe(403);
  });

  it('cookie sai chữ ký hoặc phiên hết hạn → coi như chưa đăng nhập', async () => {
    const cookie = await signIn('viewer@example.com');
    // Đổi token nhưng giữ chữ ký cũ
    const forged = cookie.replace('session_token=', 'session_token=x');
    expect(await (await get('/me', forged)).json()).toEqual({ user: null });
    expect((await get('/tree', forged)).status).toBe(401);

    const expired = await signIn('admin@example.com', { expiresIn: -1000 });
    expect(await (await get('/me', expired)).json()).toEqual({ user: null });
  });

  it('đăng nhập Google: trả về địa chỉ Google kèm callback về Worker', async () => {
    const res = await exports.default.fetch(`${ORIGIN}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ provider: 'google', callbackURL: '/', errorCallbackURL: '/dang-nhap' }),
    });
    expect(res.status).toBe(200);
    const { url } = await res.json<{ url: string }>();
    const google = new URL(url);
    expect(google.origin).toBe('https://accounts.google.com');
    expect(google.searchParams.get('client_id')).toBe(env.GOOGLE_CLIENT_ID);
    expect(google.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/callback/google`);
    expect(google.searchParams.get('prompt')).toBe('select_account');
    expect(google.searchParams.get('state')).toBeTruthy();
    // Cookie lưu trạng thái OAuth để chống giả mạo callback
    expect(res.headers.get('set-cookie')).toContain('better-auth.state');
  });

  it('chặn yêu cầu kèm cookie gửi từ trang web khác (CSRF)', async () => {
    const cookie = await signIn('viewer@example.com');
    const res = await exports.default.fetch(`${ORIGIN}/api/auth/sign-out`, {
      method: 'POST',
      headers: { cookie, origin: 'https://evil.example', 'content-type': 'application/json' },
      body: '{}',
    });
    expect(res.status).toBe(403);
    expect((await get('/tree', cookie)).status).toBe(200);
  });

  it('không cho chuyển hướng về trang web khác sau khi đăng nhập', async () => {
    const res = await exports.default.fetch(`${ORIGIN}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ provider: 'google', callbackURL: 'https://evil.example/' }),
    });
    expect(res.status).toBe(403);
  });

  it('chỉ tạo tài khoản cho email đã được mời', async () => {
    const ctx = await createAuth(env, createDb(env.DB), ORIGIN).$context;
    // Giống lúc callback Google tạo người dùng mới
    const source = { method: 'oauth', oauth: { providerId: 'google', profile: {} } } as const;
    const create = (email: string) => ctx.internalAdapter.createUser({ email, name: email, emailVerified: true }, source);

    await expect(create('la@example.com')).rejects.toMatchObject({ body: { code: NOT_INVITED_ERROR } });
    expect((await create('viewer@example.com')).email).toBe('viewer@example.com');
    expect((await create('admin@example.com')).email).toBe('admin@example.com');
    const { n } = (await env.DB.prepare('SELECT COUNT(*) AS n FROM auth_user').first<{ n: number }>())!;
    expect(n).toBe(2);
  });

  it('đăng xuất xóa phiên', async () => {
    const cookie = await signIn('viewer@example.com');
    const res = await exports.default.fetch(`${ORIGIN}/api/auth/sign-out`, {
      method: 'POST',
      headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' },
      body: '{}',
    });
    expect(res.status).toBe(200);
    expect(await (await get('/me', cookie)).json()).toEqual({ user: null });
  });
});
