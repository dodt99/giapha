import { desc, lt } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { settingsUpdateSchema, type AuditEntry } from '../../shared/api';
import { requireAdmin, type AppEnv } from '../auth';
import { auditLog } from '../db/schema';
import { parseInput } from '../errors';
import { buildExport } from '../services/backup';
import { updateSettings } from '../services/settings';
import { loadTree } from '../services/tree';
import { readJson } from './util';

/**
 * Các thao tác chỉ dành cho admin: cài đặt, nhật ký thay đổi, xuất dữ liệu.
 * Gắn ở gốc /api nên kiểm tra quyền trên từng route (không dùng `use`, vì `use`
 * sẽ áp cho mọi đường dẫn /api/* đăng ký sau nó).
 */
export const adminRoutes = new Hono<AppEnv>();

adminRoutes.patch('/settings', requireAdmin, async (c) => {
  const patch = parseInput(settingsUpdateSchema, await readJson(c));
  return c.json(await updateSettings(c.var.db, c.var.user.email, patch));
});

const auditQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  /** Lấy các mục cũ hơn mục có id này (phân trang). */
  before: z.coerce.number().int().optional(),
});

/** Nhật ký thay đổi, mới nhất trước. */
adminRoutes.get('/audit', requireAdmin, async (c) => {
  const { limit, before } = parseInput(auditQuery, c.req.query());
  const entries: AuditEntry[] = await c.var.db
    .select()
    .from(auditLog)
    .where(before !== undefined ? lt(auditLog.id, before) : undefined)
    .orderBy(desc(auditLog.id))
    .limit(limit)
    .all();
  return c.json({ entries });
});

/** Tải toàn bộ dữ liệu về dạng JSON để sao lưu. */
adminRoutes.get('/export.json', requireAdmin, async (c) => {
  const data = buildExport(await loadTree(c.var.db), new Date());
  c.header('Content-Disposition', `attachment; filename="giapha-${data.exportedAt.slice(0, 10)}.json"`);
  return c.json(data);
});
