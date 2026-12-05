import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { call, expectJson } from './test/helpers';

describe('Worker', () => {
  it('GET /api/health trả về ok khi D1 hoạt động (không cần đăng nhập)', async () => {
    const res = await exports.default.fetch('http://localhost/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('khi chưa cấu hình đăng nhập, API dữ liệu trả 401', async () => {
    const res = await exports.default.fetch('http://localhost/api/tree');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Chưa đăng nhập' });
  });
});

describe('đăng nhập và phân quyền', () => {
  it('chưa đăng nhập → 401', async () => {
    await expectJson(call('GET', '/tree', { role: null }), 401);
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
