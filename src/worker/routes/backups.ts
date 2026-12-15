import { Hono } from 'hono';
import type { BackupList } from '../../shared/api';
import { requireAdmin, type AppEnv } from '../auth';
import { conflict, notFound } from '../errors';
import { getBackup, KEEP_BACKUPS, listBackups, runBackup } from '../services/backup';

/** Sao lưu (chỉ admin): xem danh sách, sao lưu ngay, tải một bản về máy. */
export const backupRoutes = new Hono<AppEnv>();

backupRoutes.use(requireAdmin);

/** Kho R2; undefined nếu đã bỏ binding BACKUPS khỏi wrangler.jsonc (không dùng sao lưu tự động). */
const bucketOf = (env: Env): R2Bucket | undefined => (env as Partial<Env>).BACKUPS;

backupRoutes.get('/', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const bucket = bucketOf(c.env);
  if (!bucket) return c.json({ enabled: false, backups: [], upToDate: false, keep: KEEP_BACKUPS } satisfies BackupList);
  return c.json(await listBackups(c.var.db, bucket));
});

backupRoutes.post('/', async (c) => {
  const bucket = bucketOf(c.env);
  if (!bucket) throw conflict('Chưa gắn kho sao lưu R2 cho Worker (xem README).');
  return c.json(await runBackup(c.var.db, bucket, { now: new Date(), reason: 'manual' }));
});

backupRoutes.get('/:name', async (c) => {
  const bucket = bucketOf(c.env);
  const obj = bucket && (await getBackup(bucket, c.req.param('name')));
  if (!obj) throw notFound('bản sao lưu');
  return new Response(obj.body, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${c.req.param('name')}"`,
      'Content-Length': String(obj.size),
      'Cache-Control': 'private, no-store',
    },
  });
});
