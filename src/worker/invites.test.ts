import { describe, expect, it } from 'vitest';
import type { AuditEntry, Invite, InviteList } from '../shared/api';
import { call, expectJson } from './test/helpers';

const invite = (body: unknown) => expectJson<Invite>(call('POST', '/invites', { body }), 201);

describe('lời mời (chỉ admin)', () => {
  it('liệt kê: admin gốc và danh sách email đã mời', async () => {
    const list = await expectJson<InviteList>(call('GET', '/invites'), 200);
    expect(list.ownerEmail).toBe('admin@example.com');
    expect(list.invites.map((i) => i.email)).toEqual(['viewer@example.com']);
  });

  it('mời email mới: chuẩn hóa chữ thường, mặc định quyền xem, người được mời xem được ngay', async () => {
    await expectJson(call('GET', '/tree', { as: 'chu.ba@example.com' }), 403);
    const created = await invite({ email: '  Chu.Ba@Example.com ' });
    expect(created).toMatchObject({ email: 'chu.ba@example.com', role: 'viewer', invitedBy: 'admin@example.com' });
    await expectJson(call('GET', '/tree', { as: 'Chu.Ba@example.com' }), 200);
    await expectJson(call('POST', '/persons', { as: 'chu.ba@example.com', body: {} }), 403);
  });

  it('mời làm admin: người đó sửa được dữ liệu', async () => {
    await invite({ email: 'em@example.com', role: 'admin' });
    const body = { fullName: 'Nguyễn Văn A', gender: 'male', living: 'unknown' };
    await expectJson(call('POST', '/persons', { as: 'em@example.com', body }), 201);
  });

  it('kiểm tra đầu vào', async () => {
    const bad = await expectJson<{ issues: { path: string; message: string }[] }>(
      call('POST', '/invites', { body: { email: 'khong-phai-email' } }),
      400,
    );
    expect(bad.issues).toEqual([{ path: 'email', message: 'Email không hợp lệ' }]);
    await expectJson(call('POST', '/invites', { body: { email: 'a@example.com', role: 'owner' } }), 400);
  });

  it('mời trùng → 409; mời admin gốc → 400', async () => {
    expect(await expectJson(call('POST', '/invites', { body: { email: 'VIEWER@example.com' } }), 409)).toEqual({
      error: 'Email này đã được mời',
    });
    await expectJson(call('POST', '/invites', { body: { email: 'admin@example.com' } }), 400);
  });

  it('đổi quyền', async () => {
    const updated = await expectJson<Invite>(
      call('PATCH', '/invites/Viewer@example.com', { body: { role: 'admin' } }),
      200,
    );
    expect(updated.role).toBe('admin');
    await expectJson(call('GET', '/audit', { role: 'viewer' }), 200);
    await expectJson(call('PATCH', '/invites/khong-co@example.com', { body: { role: 'admin' } }), 404);
    await expectJson(call('PATCH', '/invites/admin@example.com', { body: { role: 'viewer' } }), 400);
  });

  it('không tự hạ quyền hay tự xóa mình', async () => {
    await invite({ email: 'em@example.com', role: 'admin' });
    const opts = { as: 'em@example.com' };
    expect(
      await expectJson(call('PATCH', '/invites/em@example.com', { ...opts, body: { role: 'viewer' } }), 400),
    ).toEqual({ error: 'Không thể tự đổi quyền hoặc tự xóa mình' });
    await expectJson(call('DELETE', '/invites/em@example.com', opts), 400);
    // Admin khác thì xóa được
    await expectJson(call('DELETE', '/invites/em@example.com'), 200);
  });

  it('xóa lời mời: người đó mất quyền xem ngay', async () => {
    await expectJson(call('GET', '/tree', { role: 'viewer' }), 200);
    expect(await expectJson(call('DELETE', '/invites/viewer@example.com'), 200)).toEqual({
      email: 'viewer@example.com',
    });
    await expectJson(call('GET', '/tree', { role: 'viewer' }), 403);
    await expectJson(call('DELETE', '/invites/viewer@example.com'), 404);
  });

  it('người xem không quản lý được lời mời', async () => {
    await expectJson(call('GET', '/invites', { role: 'viewer' }), 403);
    await expectJson(call('POST', '/invites', { role: 'viewer', body: { email: 'x@example.com' } }), 403);
    await expectJson(call('DELETE', '/invites/viewer@example.com', { role: 'viewer' }), 403);
  });

  it('ghi nhật ký nhưng không đổi phiên bản dữ liệu gia phả', async () => {
    const before = await expectJson<{ version: number }>(call('GET', '/tree'), 200);
    await invite({ email: 'b@example.com' });
    await expectJson(call('PATCH', '/invites/b@example.com', { body: { role: 'admin' } }), 200);
    await expectJson(call('DELETE', '/invites/b@example.com'), 200);
    const after = await expectJson<{ version: number }>(call('GET', '/tree'), 200);
    expect(after.version).toBe(before.version);

    const { entries } = await expectJson<{ entries: AuditEntry[] }>(call('GET', '/audit'), 200);
    expect(entries.map((a) => [a.entity, a.entityId, a.action])).toEqual([
      ['invite', 'b@example.com', 'delete'],
      ['invite', 'b@example.com', 'update'],
      ['invite', 'b@example.com', 'create'],
    ]);
  });
});
