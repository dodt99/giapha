import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import type { AuditEntry, UserAccount, UserList } from '../shared/api';
import { call, expectJson } from './test/helpers';

const create = (body: unknown) => expectJson<UserAccount>(call('POST', '/users', { body }), 201);
const PASSWORD = 'mat-khau-123';

const storedPassword = (username: string) =>
  env.DB.prepare(
    "SELECT a.password FROM auth_account a JOIN auth_user u ON u.id = a.user_id WHERE u.username = ? AND a.provider_id = 'credential'",
  )
    .bind(username)
    .first<{ password: string }>();

describe('tài khoản (chỉ admin)', () => {
  it('liệt kê: admin gốc và các tài khoản khác', async () => {
    const list = await expectJson<UserList>(call('GET', '/users'), 200);
    expect(list.ownerUsername).toBe('admin');
    expect(list.users).toEqual([{ username: 'viewer', name: 'Người xem', role: 'viewer', createdAt: 0 }]);
  });

  it('tạo tài khoản: chuẩn hóa chữ thường, mặc định quyền xem, dùng được ngay', async () => {
    await expectJson(call('GET', '/tree', { as: 'chu.ba' }), 401);
    const created = await create({ username: '  Chu.Ba ', name: ' Chú Ba ', password: PASSWORD });
    expect(created).toMatchObject({ username: 'chu.ba', name: 'Chú Ba', role: 'viewer' });
    expect(created).not.toHaveProperty('password');
    await expectJson(call('GET', '/tree', { as: 'chu.ba' }), 200);
    await expectJson(call('POST', '/persons', { as: 'chu.ba', body: {} }), 403);

    // Mật khẩu chỉ lưu dạng băm
    const stored = await storedPassword('chu.ba');
    expect(stored?.password).toMatch(/^pbkdf2-sha256\$\d+\$/);
    expect(stored?.password).not.toContain(PASSWORD);
  });

  it('không nhập tên hiển thị thì dùng tên đăng nhập', async () => {
    expect((await create({ username: 'co_tu', password: PASSWORD, name: '' })).name).toBe('co_tu');
    expect((await create({ username: 'bac2', password: PASSWORD })).name).toBe('bac2');
  });

  it('tạo tài khoản quản trị: người đó sửa được dữ liệu', async () => {
    await create({ username: 'em.ut', password: PASSWORD, role: 'admin' });
    const body = { fullName: 'Nguyễn Văn A', gender: 'male', living: 'unknown' };
    await expectJson(call('POST', '/persons', { as: 'em.ut', body }), 201);
  });

  it('kiểm tra đầu vào', async () => {
    const issues = async (body: unknown) =>
      (await expectJson<{ issues: { path: string; message: string }[] }>(call('POST', '/users', { body }), 400)).issues;
    expect(await issues({ username: 'chú ba', password: PASSWORD })).toEqual([
      {
        path: 'username',
        message: 'Tên đăng nhập chỉ gồm chữ cái không dấu, chữ số, dấu chấm (.) và dấu gạch dưới (_)',
      },
    ]);
    expect(await issues({ username: 'ab', password: PASSWORD })).toEqual([
      { path: 'username', message: 'Tên đăng nhập cần ít nhất 3 ký tự' },
    ]);
    expect(await issues({ username: 'chuba', password: '1234567' })).toEqual([
      { path: 'password', message: 'Mật khẩu cần ít nhất 8 ký tự' },
    ]);
    await expectJson(call('POST', '/users', { body: { username: 'chuba', password: PASSWORD, role: 'owner' } }), 400);
  });

  it('trùng tên đăng nhập → 409, kể cả tên của admin gốc', async () => {
    expect(await expectJson(call('POST', '/users', { body: { username: 'VIEWER', password: PASSWORD } }), 409)).toEqual({
      error: 'Tên đăng nhập này đã có người dùng',
    });
    expect(await expectJson(call('POST', '/users', { body: { username: 'admin', password: PASSWORD } }), 409)).toEqual({
      error: 'Tên đăng nhập này là của admin gốc',
    });
  });

  it('đổi quyền, đổi tên hiển thị', async () => {
    const updated = await expectJson<UserAccount>(call('PATCH', '/users/Viewer', { body: { role: 'admin' } }), 200);
    expect(updated).toMatchObject({ username: 'viewer', role: 'admin', name: 'Người xem' });
    await expectJson(call('GET', '/audit', { role: 'viewer' }), 200);
    const renamed = await expectJson<UserAccount>(call('PATCH', '/users/viewer', { body: { name: 'Bác Hai' } }), 200);
    expect(renamed.name).toBe('Bác Hai');
    await expectJson(call('PATCH', '/users/viewer', { body: { name: '  ' } }), 400);
    await expectJson(call('PATCH', '/users/khong.co', { body: { role: 'admin' } }), 404);
    await expectJson(call('PATCH', '/users/admin', { body: { role: 'viewer' } }), 400);
  });

  it('không tự hạ quyền hay tự xóa mình', async () => {
    await create({ username: 'em.ut', password: PASSWORD, role: 'admin' });
    const opts = { as: 'em.ut' };
    expect(await expectJson(call('PATCH', '/users/em.ut', { ...opts, body: { role: 'viewer' } }), 400)).toEqual({
      error: 'Không thể tự đổi quyền của mình',
    });
    await expectJson(call('DELETE', '/users/em.ut', opts), 400);
    await expectJson(call('POST', '/users/em.ut/password', { ...opts, body: { password: 'mat-khau-moi' } }), 400);
    // Tự đổi tên hiển thị thì được
    await expectJson(call('PATCH', '/users/em.ut', { ...opts, body: { name: 'Em Út' } }), 200);
    // Admin khác thì xóa được
    await expectJson(call('DELETE', '/users/em.ut'), 200);
  });

  it('đặt lại mật khẩu: lưu chuỗi băm mới, đăng xuất các phiên của người đó', async () => {
    await create({ username: 'chuba', password: PASSWORD });
    const before = await storedPassword('chuba');
    await env.DB.prepare(
      "INSERT INTO auth_session (id, expires_at, token, user_id, created_at, updated_at) SELECT 's1', 9e15, 'tok', id, 0, 0 FROM auth_user WHERE username = 'chuba'",
    ).run();

    expect(await expectJson(call('POST', '/users/ChuBa/password', { body: { password: 'mat-khau-moi' } }), 200)).toEqual({
      username: 'chuba',
    });
    const after = await storedPassword('chuba');
    expect(after?.password).toMatch(/^pbkdf2-sha256\$/);
    expect(after?.password).not.toBe(before?.password);
    const sessions = await env.DB.prepare('SELECT COUNT(*) AS n FROM auth_session').first<{ n: number }>();
    expect(sessions?.n).toBe(0);

    await expectJson(call('POST', '/users/chuba/password', { body: { password: 'ngan' } }), 400);
    await expectJson(call('POST', '/users/khong.co/password', { body: { password: 'mat-khau-moi' } }), 404);
    expect(await expectJson(call('POST', '/users/admin/password', { body: { password: 'mat-khau-moi' } }), 400)).toEqual({
      error: 'Đây là admin gốc (khai báo trong cấu hình), không sửa được ở đây',
    });
  });

  it('xóa tài khoản: người đó mất quyền xem ngay, phiên và link lịch bị xóa', async () => {
    await expectJson(call('GET', '/tree', { role: 'viewer' }), 200);
    await expectJson(call('POST', '/me/calendar-token', { role: 'viewer' }), 200);
    expect(await expectJson(call('DELETE', '/users/viewer'), 200)).toEqual({ username: 'viewer' });
    await expectJson(call('GET', '/tree', { role: 'viewer' }), 401);
    await expectJson(call('DELETE', '/users/viewer'), 404);
    for (const table of ['auth_user', 'auth_account', 'auth_session', 'calendar_tokens']) {
      const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>();
      expect(row?.n, table).toBe(0);
    }
  });

  it('người xem không quản lý được tài khoản', async () => {
    await expectJson(call('GET', '/users', { role: 'viewer' }), 403);
    await expectJson(call('POST', '/users', { role: 'viewer', body: { username: 'xyz', password: PASSWORD } }), 403);
    await expectJson(call('DELETE', '/users/viewer', { role: 'viewer' }), 403);
    await expectJson(call('POST', '/users/viewer/password', { role: 'viewer', body: { password: PASSWORD } }), 403);
  });

  it('ghi nhật ký (không có mật khẩu) nhưng không đổi phiên bản dữ liệu gia phả', async () => {
    const before = await expectJson<{ version: number }>(call('GET', '/tree'), 200);
    await create({ username: 'bon', password: PASSWORD });
    await expectJson(call('PATCH', '/users/bon', { body: { role: 'admin' } }), 200);
    await expectJson(call('POST', '/users/bon/password', { body: { password: 'mat-khau-moi' } }), 200);
    await expectJson(call('DELETE', '/users/bon'), 200);
    const after = await expectJson<{ version: number }>(call('GET', '/tree'), 200);
    expect(after.version).toBe(before.version);

    const { entries } = await expectJson<{ entries: AuditEntry[] }>(call('GET', '/audit'), 200);
    expect(entries.map((a) => [a.entity, a.entityId, a.action, a.actor])).toEqual([
      ['user', 'bon', 'delete', 'admin'],
      ['user', 'bon', 'update', 'admin'],
      ['user', 'bon', 'update', 'admin'],
      ['user', 'bon', 'create', 'admin'],
    ]);
    expect(JSON.stringify(entries)).not.toContain('mat-khau');
  });
});
