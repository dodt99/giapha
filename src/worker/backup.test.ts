import { createScheduledController } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BackupList, BackupRunResult, GiaphaExport, TreeData } from '../shared/api';
import { createDb } from './db/client';
import worker from './index';
import { restoreStatements } from './restore-sql';
import { scheduledBackup } from './scheduled';
import { backupName, KEEP_BACKUPS } from './services/backup';
import { loadTree } from './services/tree';
import { addChild, addPerson, call, expectJson, marry } from './test/helpers';

const list = () => expectJson<BackupList>(call('GET', '/backups'), 200);
const backupNow = () => expectJson<BackupRunResult>(call('POST', '/backups'), 200);
const download = (name: string) => call('GET', `/backups/${encodeURIComponent(name)}`);

beforeEach(async () => {
  // Kho R2 của test dùng chung giữa các test: dọn sạch trước mỗi test
  const { objects } = await env.BACKUPS.list();
  if (objects.length) await env.BACKUPS.delete(objects.map((o) => o.key));
});

describe('sao lưu', () => {
  it('chỉ admin xem và tạo được', async () => {
    await expectJson(call('GET', '/backups', { role: 'viewer' }), 403);
    await expectJson(call('POST', '/backups', { role: 'viewer' }), 403);
    await expectJson(call('GET', '/backups', { role: null }), 401);
    expect(await list()).toEqual({ enabled: true, backups: [], upToDate: false, keep: KEEP_BACKUPS });
  });

  it('sao lưu ngay, tải về đúng dữ liệu; không đổi thì không tạo bản mới', async () => {
    const a = await addPerson('Nguyễn Văn A');
    const first = await backupNow();
    expect(first.created).toBe(true);
    expect(first.backup).toMatchObject({ version: 1, persons: 1, reason: 'manual' });
    expect(first.backup.name).toMatch(/^giapha-\d{8}T\d{6}Z-v1\.json$/);

    const listed = await list();
    expect(listed.upToDate).toBe(true);
    expect(listed.backups).toEqual([first.backup]);

    const res = await download(first.backup.name);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toBe(`attachment; filename="${first.backup.name}"`);
    const data = await res.json<GiaphaExport>();
    expect(data).toMatchObject({ format: 'giapha-export', formatVersion: 1, version: 1 });
    expect(data.persons.map((p) => p.id)).toEqual([a.id]);
    expect(first.backup.size).toBe(new TextEncoder().encode(JSON.stringify(data)).length);

    // Không có thay đổi: trả lại bản cũ
    expect(await backupNow()).toEqual({ created: false, backup: first.backup });

    // Đổi lời mời không phải thay đổi gia phả
    await expectJson(call('POST', '/invites', { body: { email: 'moi@example.com', role: 'viewer' } }), 201);
    expect((await backupNow()).created).toBe(false);

    await addPerson('Nguyễn Văn B');
    expect((await list()).upToDate).toBe(false);
    const second = await backupNow();
    expect(second.created).toBe(true);
    expect(second.backup.version).toBe(2);
    expect((await list()).backups.map((b) => b.name)).toEqual([second.backup.name, first.backup.name].sort().reverse());
  });

  it('cùng phiên bản nhưng lịch sử khác (sau khi khôi phục Time Travel) vẫn sao lưu', async () => {
    await addPerson('Nguyễn Văn A');
    expect((await backupNow()).created).toBe(true);
    // Giả lập: khôi phục về trước rồi sửa lại đúng số lần → cùng data_version, khác nội dung
    await env.DB.prepare('UPDATE audit_log SET at = at + 1000').run();
    expect((await backupNow()).created).toBe(true);
  });

  it(`giữ ${KEEP_BACKUPS} bản gần nhất`, async () => {
    for (let i = 0; i < KEEP_BACKUPS; i++) {
      const name = backupName(new Date(Date.UTC(2025, 0, 1 + i)), 0);
      await env.BACKUPS.put(`backups/${name}`, '{}', { customMetadata: { version: '0', stamp: 'cũ' } });
    }
    await env.BACKUPS.put('khac/khong-phai-sao-luu.txt', 'x');
    await addPerson('Nguyễn Văn A');
    const { backup } = await backupNow();

    const { backups } = await list();
    expect(backups).toHaveLength(KEEP_BACKUPS);
    expect(backups[0]!.name).toBe(backup.name);
    expect(backups.at(-1)!.name).toBe(backupName(new Date(Date.UTC(2025, 0, 2)), 0));
    expect(await env.BACKUPS.head('khac/khong-phai-sao-luu.txt')).not.toBeNull();
  });

  it('chỉ tải được file trong kho sao lưu', async () => {
    await env.BACKUPS.put('khac/bi-mat.json', '{}');
    expect((await download('../khac/bi-mat.json')).status).toBe(404);
    expect((await download('giapha-20250101T000000Z-v1.json')).status).toBe(404);
    expect((await call('GET', '/backups/giapha-20250101T000000Z-v1.json', { role: 'viewer' })).status).toBe(403);
  });

  it('Cron Trigger hằng tuần tạo bản sao lưu tự động', async () => {
    await addPerson('Nguyễn Văn A');
    const now = new Date('2026-12-19T19:17:00Z');
    await scheduledBackup(env, now);
    const { backups } = await list();
    expect(backups).toEqual([
      expect.objectContaining({ name: 'giapha-20261219T191700Z-v1.json', reason: 'scheduled', persons: 1 }),
    ]);

    // Gọi qua đúng handler `scheduled` của Worker
    await addPerson('Nguyễn Văn B');
    const controller = createScheduledController({
      scheduledTime: new Date('2026-12-26T19:17:00Z'),
      cron: '17 19 * * SAT',
    });
    await worker.scheduled(controller, env);
    expect((await list()).backups[0]!.name).toBe('giapha-20261226T191700Z-v2.json');
  });
});

describe('khôi phục từ file sao lưu (scripts/restore-backup.ts)', () => {
  const sortTree = (t: TreeData) => ({
    persons: [...t.persons].sort((a, b) => a.id.localeCompare(b.id)),
    unions: [...t.unions].sort((a, b) => a.id.localeCompare(b.id)),
    children: [...t.children].sort((a, b) => `${a.unionId}${a.childId}`.localeCompare(`${b.unionId}${b.childId}`)),
    settings: t.settings,
  });

  it('đưa dữ liệu về đúng như trong file, phiên bản tăng để máy khác tải lại', async () => {
    const cha = await addPerson("Nguyễn Văn O'Brien", {
      living: 'deceased',
      death: { cal: 'lunar', y: 1990, m: 3, d: 12 },
      notes: 'Dòng 1\nDòng 2 có "ngoặc" và \\ gạch chéo\r\nhết.',
    });
    const me = await addPerson('Trần Thị B', { gender: 'female' });
    const u = await marry(cha.id, me.id, { notes: 'Cưới năm 1960' });
    const con = await addPerson('Nguyễn Văn C');
    await addChild(u.id, con.id, { birthOrder: 1 });
    await expectJson(call('PATCH', '/settings', { body: { clanName: 'Họ Nguyễn', rootPersonId: cha.id } }), 200);

    const db = createDb(env.DB);
    const saved = await loadTree(db);
    const statements = restoreStatements({ format: 'giapha-export', formatVersion: 1, exportedAt: '', ...saved });
    expect(statements.every((s) => !/[\r\n]/.test(s))).toBe(true);

    // Sau đó dữ liệu bị sửa, xóa lung tung
    await addPerson('Người thêm sau');
    await expectJson(call('DELETE', `/persons/${con.id}`), 200);
    const before = await loadTree(db);

    await env.DB.batch(statements.map((s) => env.DB.prepare(s)));
    const restored = await loadTree(db);
    expect(sortTree(restored)).toEqual(sortTree(saved));
    expect(restored.version).toBe(before.version + 1);
  });

  it('từ chối file không phải bản sao lưu', () => {
    expect(() => restoreStatements({} as GiaphaExport)).toThrow('giapha-export');
    expect(() => restoreStatements({ format: 'giapha-export', formatVersion: 2 } as unknown as GiaphaExport)).toThrow(
      'formatVersion',
    );
  });
});
