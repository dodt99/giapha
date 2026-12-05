import { Hono } from 'hono';

export const api = new Hono<{ Bindings: Env }>();

/** Kiểm tra Worker và D1 còn hoạt động. */
api.get('/health', async (c) => {
  const row = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
  return c.json({ ok: row?.ok === 1 });
});

// Đăng ký cuối cùng: mọi đường dẫn /api/* chưa khai báo trả 404 dạng JSON.
api.all('*', (c) => c.json({ error: 'Không tìm thấy' }, 404));
