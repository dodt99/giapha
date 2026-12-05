import { describe, expect, it } from 'vitest';
import type { ApiError, AuditEntry, MutationResult, Settings, TreeData } from '../shared/api';
import { addChild, addPerson, call, expectJson, marry } from './test/helpers';

describe('GET /api/tree', () => {
  it('database trống: phiên bản 0, cài đặt mặc định', async () => {
    expect(await expectJson<TreeData>(call('GET', '/tree'), 200)).toEqual({
      version: 0,
      persons: [],
      unions: [],
      children: [],
      settings: {
        clanName: '',
        rootPersonId: null,
        gioRules: { leapMonth: 'regular', missingDay30: 'last-day' },
        calendarCutoverYear: 1968,
      },
    });
  });

  it('mỗi lần ghi tăng phiên bản đúng 1', async () => {
    const a = await addPerson('A');
    const b = await addPerson('B', { gender: 'female' });
    const u = await marry(a.id, b.id);
    await addChild(u.id, (await addPerson('C')).id);
    const t = await expectJson<TreeData>(call('GET', '/tree'), 200);
    expect(t.version).toBe(5);
    expect([t.persons.length, t.unions.length, t.children.length]).toEqual([3, 1, 1]);
  });

  it('lỗi kiểm tra không làm tăng phiên bản', async () => {
    await addPerson('A');
    await expectJson(call('POST', '/persons', { body: { fullName: '' } }), 400);
    expect((await expectJson<TreeData>(call('GET', '/tree'), 200)).version).toBe(1);
  });

  it('ETag: trả 304 khi client đã có đúng phiên bản (kể cả dạng W/)', async () => {
    await addPerson('A');
    const first = await call('GET', '/tree', { role: 'viewer' });
    expect(first.headers.get('ETag')).toBe('"v1"');
    expect(first.headers.get('Cache-Control')).toBe('private, no-cache');

    for (const tag of ['"v1"', 'W/"v1"', '"v0", W/"v1"']) {
      const res = await call('GET', '/tree', { role: 'viewer', headers: { 'If-None-Match': tag } });
      expect(res.status).toBe(304);
      expect(await res.text()).toBe('');
    }

    await addPerson('B');
    const stale = await call('GET', '/tree', { role: 'viewer', headers: { 'If-None-Match': '"v1"' } });
    expect(stale.status).toBe(200);
    expect(stale.headers.get('ETag')).toBe('"v2"');
    expect(((await stale.json()) as TreeData).persons).toHaveLength(2);
  });
});

describe('cài đặt', () => {
  it('sửa từng phần, giữ nguyên phần còn lại', async () => {
    const root = await addPerson('Thủy tổ');
    const res = await expectJson<MutationResult<Settings>>(
      call('PATCH', '/settings', { body: { clanName: 'Họ Nguyễn', rootPersonId: root.id } }),
      200,
    );
    expect(res.data).toMatchObject({ clanName: 'Họ Nguyễn', rootPersonId: root.id, calendarCutoverYear: 1968 });
    await expectJson(call('PATCH', '/settings', { body: { calendarCutoverYear: 1976 } }), 200);
    const t = await expectJson<TreeData>(call('GET', '/tree'), 200);
    expect(t.settings).toMatchObject({ clanName: 'Họ Nguyễn', rootPersonId: root.id, calendarCutoverYear: 1976 });
  });

  it('thủy tổ phải là người có trong gia phả; dữ liệu sai bị từ chối', async () => {
    expect((await expectJson<ApiError>(call('PATCH', '/settings', { body: { rootPersonId: 'khong-co' } }), 400)).error).toBe(
      'Không tìm thấy người được chọn làm thủy tổ',
    );
    await expectJson(call('PATCH', '/settings', { body: { gioRules: { leapMonth: 'x', missingDay30: 'last-day' } } }), 400);
    await expectJson(call('PATCH', '/settings', { body: { khac: 1 } }), 400);
    await expectJson(call('PATCH', '/settings', { body: {} }), 400);
  });
});

describe('nhật ký thay đổi', () => {
  it('ghi lại ai làm gì, trước và sau, mới nhất trước', async () => {
    const a = await addPerson('A');
    await expectJson(call('PATCH', `/persons/${a.id}`, { body: { fullName: 'A2' } }), 200);
    await expectJson(call('DELETE', `/persons/${a.id}`), 200);
    const { entries } = await expectJson<{ entries: AuditEntry[] }>(call('GET', '/audit'), 200);
    expect(entries.map((e) => [e.entity, e.action])).toEqual([
      ['person', 'delete'],
      ['person', 'update'],
      ['person', 'create'],
    ]);
    expect(entries.every((e) => e.actor === 'admin@example.com' && e.entityId === a.id)).toBe(true);
    expect(entries[1]).toMatchObject({ before: { fullName: 'A' }, after: { fullName: 'A2' } });
    expect(entries[0]!.after).toBeNull();
  });

  it('phân trang bằng limit và before', async () => {
    for (const name of ['A', 'B', 'C']) await addPerson(name);
    const page1 = await expectJson<{ entries: AuditEntry[] }>(call('GET', '/audit?limit=2'), 200);
    expect(page1.entries).toHaveLength(2);
    const page2 = await expectJson<{ entries: AuditEntry[] }>(
      call('GET', `/audit?limit=2&before=${page1.entries[1]!.id}`),
      200,
    );
    expect(page2.entries.map((e) => (e.after as { fullName: string }).fullName)).toEqual(['A']);
    await expectJson(call('GET', '/audit?limit=0'), 400);
  });
});

describe('xuất dữ liệu', () => {
  it('tải file JSON chứa toàn bộ dữ liệu', async () => {
    await addPerson('A');
    const res = await call('GET', '/export.json');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Disposition')).toMatch(/^attachment; filename="giapha-\d{4}-\d{2}-\d{2}\.json"$/);
    const body = (await res.json()) as TreeData & { format: string; formatVersion: number };
    expect(body).toMatchObject({ format: 'giapha-export', formatVersion: 1, version: 1 });
    expect(body.persons).toHaveLength(1);
  });
});
