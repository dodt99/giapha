import { env, exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { missingAuthConfig } from './auth/better-auth';
import { call, expectJson } from './test/helpers';

describe('Worker', () => {
  it('GET /api/health trả về ok khi D1 hoạt động (không cần đăng nhập)', async () => {
    const res = await exports.default.fetch('http://localhost/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, database: 'ok', missingSecrets: [] });
  });

  it('GET /api/health báo chưa chạy migration', async () => {
    await env.DB.prepare('DROP TABLE meta').run();
    const res = await exports.default.fetch('http://localhost/api/health');
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ ok: false, database: 'not-migrated' });
  });

  it('thiếu secret nào thì báo tên secret đó (ADMIN_USERNAME, ADMIN_PASSWORD cũng bắt buộc)', () => {
    expect(missingAuthConfig(env)).toEqual([]);
    expect(missingAuthConfig({ ...env, ADMIN_USERNAME: ' ', ADMIN_PASSWORD: '' })).toEqual([
      'ADMIN_USERNAME',
      'ADMIN_PASSWORD',
    ]);
  });

  it('chưa có cookie đăng nhập → API dữ liệu trả 401', async () => {
    const res = await exports.default.fetch('http://localhost/api/tree');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Chưa đăng nhập' });
  });
});

describe('đăng nhập và phân quyền', () => {
  it('chưa đăng nhập → 401', async () => {
    await expectJson(call('GET', '/tree', { role: null }), 401);
  });

  it('phiên của tài khoản không còn (đã bị xóa) → coi như chưa đăng nhập', async () => {
    expect(await expectJson(call('GET', '/tree', { as: 'nguoi.la' }), 401)).toEqual({ error: 'Chưa đăng nhập' });
  });

  it('admin gốc nhận theo ADMIN_USERNAME, không phân biệt hoa thường', async () => {
    await expectJson(call('GET', '/audit', { as: 'ADMIN' }), 200);
  });

  it('GET /api/me cho biết ai đang đăng nhập và vai trò', async () => {
    expect(await expectJson(call('GET', '/me', { role: null }), 200)).toEqual({ user: null });
    expect(await expectJson(call('GET', '/me', { role: 'viewer' }), 200)).toEqual({
      user: { username: 'viewer', name: 'Người xem', role: 'viewer', owner: false },
    });
    expect(await expectJson(call('GET', '/me', { as: 'Admin' }), 200)).toEqual({
      user: { username: 'admin', name: 'Admin', role: 'admin', owner: true },
    });
    expect(await expectJson(call('GET', '/me', { as: 'nguoi.la' }), 200)).toEqual({ user: null });
    const res = await call('GET', '/me');
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('người xem đọc được nhưng không sửa được', async () => {
    await expectJson(call('GET', '/tree', { role: 'viewer' }), 200);
    const body = { fullName: 'A', gender: 'male', living: 'unknown' };
    expect(await expectJson(call('POST', '/persons', { role: 'viewer', body }), 403)).toEqual({
      error: 'Chỉ admin mới được thay đổi dữ liệu',
    });
    await expectJson(call('PATCH', '/settings', { role: 'viewer', body: { clanName: 'X' } }), 403);
    await expectJson(call('GET', '/audit', { role: 'viewer' }), 403);
    await expectJson(call('GET', '/export.json', { role: 'viewer' }), 403);
  });

  it('đường dẫn không tồn tại → 404 dạng JSON', async () => {
    expect(await expectJson(call('GET', '/khong-co', { role: 'viewer' }), 404)).toEqual({ error: 'Không tìm thấy' });
  });

  it('body không phải JSON → 400', async () => {
    expect(await expectJson(call('POST', '/persons', { rawBody: '{không phải json' }), 400)).toEqual({
      error: 'Dữ liệu gửi lên không phải JSON hợp lệ',
    });
  });
});
