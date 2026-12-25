import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import type { CalendarLinkResponse } from '../shared/api';
import { addPerson, call, callPath, expectJson, VIEWER_USERNAME } from './test/helpers';

const getLink = (role: 'admin' | 'viewer' = 'viewer') =>
  expectJson<CalendarLinkResponse>(call('GET', '/me/calendar-token', { role }), 200);
const renew = (role: 'admin' | 'viewer' = 'viewer') =>
  expectJson<CalendarLinkResponse>(call('POST', '/me/calendar-token', { role }), 200);
const feed = (token: string, headers: Record<string, string> = {}) => callPath(`/cal/${token}.ics`, { headers });

describe('link lịch của người dùng', () => {
  it('cần đăng nhập', async () => {
    await expectJson(call('GET', '/me/calendar-token', { role: null }), 401);
    await expectJson(call('POST', '/me/calendar-token', { role: null }), 401);
  });

  it('người xem tạo, đổi, tắt link của mình', async () => {
    expect(await getLink()).toEqual({ calendar: null });
    const first = (await renew()).calendar!;
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(first.lastUsedAt).toBeNull();
    expect((await getLink()).calendar).toEqual(first);
    // Mỗi người một link riêng
    expect((await getLink('admin')).calendar).toBeNull();

    const second = (await renew()).calendar!;
    expect(second.token).not.toBe(first.token);
    expect((await feed(first.token)).status).toBe(404);
    expect((await feed(second.token)).status).toBe(200);

    expect(await expectJson(call('DELETE', '/me/calendar-token', { role: 'viewer' }), 200)).toEqual({ calendar: null });
    expect((await feed(second.token)).status).toBe(404);
  });
});

describe('GET /cal/<token>.ics', () => {
  it('trả lịch ngày giỗ, không cần đăng nhập', async () => {
    const root = await addPerson('Nguyễn Văn Tổ', {
      living: 'deceased',
      death: { cal: 'lunar', m: 3, d: 12 },
    });
    await addPerson('Lê Thị Sống', { gender: 'female', living: 'alive' });
    await addPerson('Trần Văn Thiếu', {
      living: 'deceased',
      death: { cal: 'lunar', y: 1990 },
    });
    await expectJson(
      call('PATCH', '/settings', {
        body: { rootPersonId: root.id, clanName: 'Họ Nguyễn' },
      }),
      200,
    );
    const { token } = (await renew()).calendar!;

    const res = await feed(token);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    const ics = (await res.text()).replace(/\r\n /g, '');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('X-WR-CALNAME:Ngày giỗ – Họ Nguyễn');
    // Khoảng 13–14 tháng: một hoặc hai lần giỗ mỗi người
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBeOneOf([1, 2]);
    expect(ics).toContain('SUMMARY:Giỗ Nguyễn Văn Tổ (đời 1) – 12/3 âm lịch');
    expect(ics).toContain(`URL:http://localhost/nguoi/${root.id}`);
    expect(ics).not.toContain('Lê Thị Sống');
    expect(ics).not.toContain('Trần Văn Thiếu');

    const row = await env.DB.prepare('SELECT last_used_at FROM calendar_tokens WHERE token = ?').bind(token).first();
    expect(row?.last_used_at).toEqual(expect.any(Number));
  });

  it('trả 304 khi dữ liệu chưa đổi', async () => {
    await addPerson('Nguyễn Văn A', {
      living: 'deceased',
      death: { cal: 'lunar', m: 1, d: 5 },
    });
    const { token } = (await renew()).calendar!;
    const first = await feed(token);
    const etag = first.headers.get('etag')!;
    expect(etag).toMatch(/^"gio\d+-v\d+-\d{4}-\d\d-\d\d"$/);

    const again = await feed(token, { 'If-None-Match': `W/${etag}` });
    expect(again.status).toBe(304);

    await addPerson('Nguyễn Văn B', {
      living: 'deceased',
      death: { cal: 'lunar', m: 2, d: 5 },
    });
    const changed = await feed(token, { 'If-None-Match': etag });
    expect(changed.status).toBe(200);
    expect(changed.headers.get('etag')).not.toBe(etag);
    expect(await changed.text()).toContain('Nguyễn Văn B');
  });

  it('lọc theo chi bằng ?chi=', async () => {
    const head = await addPerson('Nguyễn Văn Trưởng', { living: 'deceased', death: { cal: 'lunar', m: 1, d: 5 } });
    const other = await addPerson('Nguyễn Văn Khác', { living: 'deceased', death: { cal: 'lunar', m: 2, d: 5 } });
    const { token } = (await renew()).calendar!;
    const res = await callPath(`/cal/${token}.ics?chi=${head.id}`);
    const ics = (await res.text()).replace(/\r\n /g, '');
    expect(ics).toContain('X-WR-CALNAME:Ngày giỗ – chi Nguyễn Văn Trưởng');
    expect(ics).not.toContain(other.fullName);
    // ETag khác với lịch cả họ
    const all = await feed(token);
    expect(all.headers.get('etag')).not.toBe(res.headers.get('etag'));
    expect(await all.text()).toContain(other.fullName);
  });

  it('người đứng đầu chi đã bị xóa: 404, không trả ngày giỗ của cả họ', async () => {
    const death = { cal: 'lunar', m: 1, d: 10 } as const;
    const head = await addPerson('Nguyễn Văn Trưởng', { living: 'deceased', death });
    await addPerson('Nguyễn Văn Khác', { living: 'deceased', death });
    const { token } = (await renew()).calendar!;
    const path = `/cal/${token}.ics?chi=${head.id}`;
    const before = await callPath(path);
    expect(before.status).toBe(200);
    const etag = before.headers.get('etag')!;

    await expectJson(call('DELETE', `/persons/${head.id}`), 200);
    const after = await callPath(path, { headers: { 'if-none-match': etag } });
    expect(after.status).toBe(404);
    expect(after.headers.get('cache-control')).toBe('no-store');
    expect(await after.text()).not.toContain('Nguyễn Văn Khác');
    // Link của cả họ vẫn dùng được
    expect((await feed(token)).status).toBe(200);
  });

  it('token sai hoặc tài khoản đã bị xóa: 404', async () => {
    expect((await feed('khong-hop-le')).status).toBe(404);
    expect((await feed('A'.repeat(32))).status).toBe(404);
    expect((await callPath('/cal/abc')).status).toBe(404);

    const { token } = (await renew()).calendar!;
    expect((await feed(token)).status).toBe(200);
    await expectJson(call('DELETE', `/users/${VIEWER_USERNAME}`), 200);
    expect((await feed(token)).status).toBe(404);
    const rows = await env.DB.prepare('SELECT COUNT(*) AS n FROM calendar_tokens').first<{ n: number }>();
    expect(rows?.n).toBe(0);
  });

  it('token của tài khoản không còn (ví dụ còn sót lại) không dùng được', async () => {
    await env.DB.prepare('INSERT INTO calendar_tokens (token, username, created_at) VALUES (?, ?, 0)')
      .bind('B'.repeat(32), 'nguoi.la')
      .run();
    expect((await feed('B'.repeat(32))).status).toBe(404);
  });
});
