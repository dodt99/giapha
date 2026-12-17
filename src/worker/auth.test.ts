/**
 * Kiểm tra Better Auth thật (không giả lập) bên trong Worker: đăng nhập bằng tên
 * đăng nhập và mật khẩu, phiên trong cookie, admin gốc theo ADMIN_USERNAME và
 * ADMIN_PASSWORD, đổi mật khẩu, giới hạn số lần thử, chống CSRF.
 */
import { env, exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import type { MeResponse, Role } from '../shared/api';
import { createApp } from './app';
import { betterAuthProvider } from './auth';
import { createDb } from './db/client';
import { createUser } from './services/users';

const ORIGIN = 'http://localhost';
const OWNER_PASSWORD = env.ADMIN_PASSWORD;

type Env = typeof env;

/** Gọi Worker; truyền `withEnv` để chạy với secret khác (ví dụ đổi ADMIN_PASSWORD). */
function send(path: string, init: RequestInit = {}, withEnv?: Partial<Env>): Promise<Response> {
  const url = `${ORIGIN}/api${path}`;
  if (!withEnv) return exports.default.fetch(url, init);
  return Promise.resolve(createApp({ auth: betterAuthProvider }).request(url, init, { ...env, ...withEnv }));
}

const post = (path: string, body: unknown, opts: { cookie?: string; ip?: string; origin?: string } = {}, withEnv?: Partial<Env>) =>
  send(
    path,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: opts.origin ?? ORIGIN,
        ...(opts.cookie ? { cookie: opts.cookie } : {}),
        ...(opts.ip ? { 'cf-connecting-ip': opts.ip } : {}),
      },
      body: JSON.stringify(body),
    },
    withEnv,
  );

const get = (path: string, cookie?: string) => send(path, { headers: cookie ? { cookie } : {} });

/** Lấy cookie phiên từ Set-Cookie của lần đăng nhập. */
function sessionCookie(res: Response): string {
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith('better-auth.session_token='));
  if (!cookie) throw new Error(`Không có cookie phiên (HTTP ${res.status})`);
  return cookie.split(';')[0]!;
}

let ipCounter = 0;
/** Mỗi lần đăng nhập dùng một IP riêng để không đụng giới hạn số lần thử (trừ test giới hạn). */
const freshIp = () => `203.0.113.${++ipCounter % 250}`;

function signIn(username: string, password: string, ip = freshIp(), withEnv?: Partial<Env>) {
  return post('/auth/sign-in/username', { username, password }, { ip }, withEnv);
}

async function login(username: string, password: string): Promise<string> {
  const res = await signIn(username, password);
  expect(res.status, await res.clone().text()).toBe(200);
  return sessionCookie(res);
}

async function addAccount(username: string, password: string, role: Role = 'viewer') {
  await createUser(createDb(env.DB), 'admin', env, { username, name: username, password, role });
}

const me = async (cookie: string) => (await (await get('/me', cookie)).json<MeResponse>()).user;

describe('đăng nhập bằng tên đăng nhập và mật khẩu', () => {
  it('đúng mật khẩu: có phiên, /api/me trả vai trò, đọc được dữ liệu', async () => {
    await addAccount('chuba', 'mat-khau-123');
    const res = await signIn('chuba', 'mat-khau-123');
    expect(res.status).toBe(200);
    const setCookie = res.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    const cookie = sessionCookie(res);

    expect(await me(cookie)).toEqual({ username: 'chuba', name: 'chuba', role: 'viewer', owner: false });
    expect((await get('/tree', cookie)).status).toBe(200);
    expect((await get('/audit', cookie)).status).toBe(403);
  });

  it('tên đăng nhập không phân biệt hoa thường', async () => {
    await addAccount('chuba', 'mat-khau-123');
    expect((await signIn('ChuBa', 'mat-khau-123')).status).toBe(200);
  });

  it('sai mật khẩu hoặc không có tài khoản: cùng một câu báo lỗi', async () => {
    await addAccount('chuba', 'mat-khau-123');
    for (const [username, password] of [
      ['chuba', 'mat-khau-sai'],
      ['khong.co', 'mat-khau-123'],
      ['viewer', 'mat-khau-123'], // tài khoản chưa có mật khẩu
    ]) {
      const res = await signIn(username!, password!);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
      expect(res.headers.get('set-cookie') ?? '').not.toContain('session_token=');
    }
    const res = await signIn('chú ba', 'mat-khau-123');
    expect(res.status).toBe(422);
    expect((await res.json<{ error: string }>()).error).toContain('chữ cái không dấu');
  });

  it('cookie sai chữ ký hoặc phiên hết hạn → coi như chưa đăng nhập', async () => {
    await addAccount('chuba', 'mat-khau-123');
    const cookie = await login('chuba', 'mat-khau-123');
    const forged = cookie.replace('session_token=', 'session_token=x');
    expect(await me(forged)).toBeNull();
    expect((await get('/tree', forged)).status).toBe(401);

    await env.DB.prepare('UPDATE auth_session SET expires_at = ?').bind(Date.now() - 1000).run();
    expect(await me(cookie)).toBeNull();
  });

  it('đăng xuất xóa phiên', async () => {
    await addAccount('chuba', 'mat-khau-123');
    const cookie = await login('chuba', 'mat-khau-123');
    const res = await post('/auth/sign-out', {}, { cookie });
    expect(res.status).toBe(200);
    expect(await me(cookie)).toBeNull();
  });

  it('chặn yêu cầu kèm cookie gửi từ trang web khác (CSRF)', async () => {
    await addAccount('chuba', 'mat-khau-123');
    const cookie = await login('chuba', 'mat-khau-123');
    const res = await post('/auth/sign-out', {}, { cookie, origin: 'https://evil.example' });
    expect(res.status).toBe(403);
    expect((await get('/tree', cookie)).status).toBe(200);
  });

  it('không tự đăng ký, không đăng nhập bằng email hay Google, không tự sửa tài khoản', async () => {
    for (const path of ['/auth/sign-up/email', '/auth/sign-in/email', '/auth/sign-in/social', '/auth/update-user']) {
      const res = await post(path, { email: 'a@giapha.invalid', password: 'mat-khau-123', name: 'A', username: 'a' });
      expect(res.status, path).toBe(404);
    }
    const { n } = (await env.DB.prepare('SELECT COUNT(*) AS n FROM auth_user').first<{ n: number }>())!;
    expect(n).toBe(1);
  });

  it('xóa tài khoản, đổi quyền: có hiệu lực ngay với phiên đang mở', async () => {
    await addAccount('chuba', 'mat-khau-123');
    const cookie = await login('chuba', 'mat-khau-123');
    expect((await get('/audit', cookie)).status).toBe(403);
    await env.DB.prepare("UPDATE auth_user SET role = 'admin' WHERE username = 'chuba'").run();
    expect((await get('/audit', cookie)).status).toBe(200);

    await env.DB.prepare("DELETE FROM auth_session").run();
    expect(await me(cookie)).toBeNull();
    expect((await get('/tree', cookie)).status).toBe(401);
  });

  it('đổi mật khẩu: kiểm tra mật khẩu cũ, đăng xuất các máy khác', async () => {
    await addAccount('chuba', 'mat-khau-123');
    const other = await login('chuba', 'mat-khau-123');
    const cookie = await login('chuba', 'mat-khau-123');
    const change = (body: object) =>
      post('/auth/change-password', { revokeOtherSessions: true, ...body }, { cookie, ip: freshIp() });

    let res = await change({ currentPassword: 'sai-roi-123', newPassword: 'mat-khau-moi' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Mật khẩu hiện tại không đúng.' });

    res = await change({ currentPassword: 'mat-khau-123', newPassword: 'ngan' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Mật khẩu mới cần ít nhất 8 ký tự.' });

    res = await change({ currentPassword: 'mat-khau-123', newPassword: 'mat-khau-moi' });
    expect(res.status).toBe(200);
    const renewed = sessionCookie(res);
    expect(await me(renewed)).toMatchObject({ username: 'chuba' });
    expect(await me(other)).toBeNull();

    expect((await signIn('chuba', 'mat-khau-123')).status).toBe(401);
    expect((await signIn('chuba', 'mat-khau-moi')).status).toBe(200);
  });

  it('thử đăng nhập quá 10 lần từ một IP → 429, IP khác vẫn đăng nhập được', async () => {
    await addAccount('chuba', 'mat-khau-123');
    const ip = '198.51.100.7';
    for (let i = 0; i < 10; i++) expect((await signIn('chuba', `sai-${i}-xxxx`, ip)).status).toBe(401);
    const blocked = await signIn('chuba', 'mat-khau-123', ip);
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ error: 'Thử đăng nhập quá nhiều lần. Hãy chờ vài phút rồi thử lại.' });
    expect((await signIn('chuba', 'mat-khau-123', '198.51.100.8')).status).toBe(200);
  });
});

describe('admin gốc (ADMIN_USERNAME, ADMIN_PASSWORD)', () => {
  it('lần đầu đăng nhập thì tạo tài khoản; mật khẩu không lưu trong D1', async () => {
    const cookie = await login('ADMIN', OWNER_PASSWORD);
    expect(await me(cookie)).toEqual({ username: 'admin', name: 'admin', role: 'admin', owner: true });
    expect((await get('/audit', cookie)).status).toBe(200);
    const row = await env.DB.prepare(
      "SELECT a.password FROM auth_account a JOIN auth_user u ON u.id = a.user_id WHERE u.username = 'admin'",
    ).first<{ password: string }>();
    expect(row?.password).not.toContain(OWNER_PASSWORD);

    // Lần sau vẫn đăng nhập được, không tạo thêm tài khoản
    await login('admin', OWNER_PASSWORD);
    const { n } = (await env.DB.prepare("SELECT COUNT(*) AS n FROM auth_user WHERE username = 'admin'").first<{
      n: number;
    }>())!;
    expect(n).toBe(1);
  });

  it('mật khẩu gõ theo kiểu dấu khác (Unicode tổ hợp) vẫn đúng; sai mật khẩu thì 401', async () => {
    expect((await signIn('admin', OWNER_PASSWORD.normalize('NFD'))).status).toBe(200);
    expect((await signIn('admin', 'mat khau goc 123')).status).toBe(401);
  });

  it('đổi secret ADMIN_PASSWORD: mật khẩu cũ hết dùng được', async () => {
    const changed = { ADMIN_PASSWORD: 'mat-khau-moi-cua-admin' };
    expect((await signIn('admin', OWNER_PASSWORD, freshIp(), changed)).status).toBe(401);
    expect((await signIn('admin', 'mat-khau-moi-cua-admin', freshIp(), changed)).status).toBe(200);
  });

  it('đổi ADMIN_USERNAME: tài khoản admin gốc cũ không đăng nhập bằng ADMIN_PASSWORD được nữa', async () => {
    await login('admin', OWNER_PASSWORD);
    const changed = { ADMIN_USERNAME: 'truong.ho' };
    expect((await signIn('admin', OWNER_PASSWORD, freshIp(), changed)).status).toBe(401);
    expect((await signIn('truong.ho', OWNER_PASSWORD, freshIp(), changed)).status).toBe(200);
  });

  it('tài khoản thường trùng tên với ADMIN_USERNAME: mật khẩu cũ của tài khoản đó bị thay bằng ADMIN_PASSWORD', async () => {
    await addAccount('truong.ho', 'mat-khau-cu-123');
    const changed = { ADMIN_USERNAME: 'truong.ho' };
    expect((await signIn('truong.ho', 'mat-khau-cu-123', freshIp(), changed)).status).toBe(401);
    expect((await signIn('truong.ho', OWNER_PASSWORD, freshIp(), changed)).status).toBe(200);
  });

  it('không đổi mật khẩu trong app được (đổi bằng secret)', async () => {
    const cookie = await login('admin', OWNER_PASSWORD);
    const res = await post(
      '/auth/change-password',
      { currentPassword: OWNER_PASSWORD, newPassword: 'mat-khau-moi-123' },
      { cookie, ip: freshIp() },
    );
    expect(res.status).toBe(400);
    expect((await res.json<{ error: string }>()).error).toContain('ADMIN_PASSWORD');
    expect((await signIn('admin', OWNER_PASSWORD)).status).toBe(200);
  });

  it('thiếu ADMIN_PASSWORD: không đăng nhập được, báo thiếu cấu hình', async () => {
    const res = await signIn('admin', '', freshIp(), { ADMIN_PASSWORD: '' });
    expect(res.status).toBe(500);
    expect((await res.json<{ error: string }>()).error).toContain('ADMIN_PASSWORD');
  });
});
