import { Hono } from 'hono';
import type { ApiError } from '../shared/api';
import type { AppEnv, Authenticator } from './auth';
import { createDb } from './db/client';
import { HttpError } from './errors';
import { adminRoutes } from './routes/admin';
import { personRoutes } from './routes/persons';
import { treeRoutes } from './routes/tree';
import { unionRoutes } from './routes/unions';

export interface AppDeps {
  /** Xác định người dùng cho mọi /api/* (trừ /api/health). */
  authenticate: Authenticator;
}

export function createApp({ authenticate }: AppDeps) {
  const app = new Hono<AppEnv>();

  app.onError((err, c) => {
    if (err instanceof HttpError) {
      const body: ApiError = { error: err.message };
      if (err.issues) body.issues = err.issues;
      return c.json(body, err.status);
    }
    console.error(err);
    return c.json({ error: 'Lỗi máy chủ' } satisfies ApiError, 500);
  });

  const api = new Hono<AppEnv>();

  /** Kiểm tra Worker và D1 còn hoạt động (không cần đăng nhập). */
  api.get('/health', async (c) => {
    const row = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
    return c.json({ ok: row?.ok === 1 });
  });

  api.use(async (c, next) => {
    c.set('db', createDb(c.env.DB));
    await next();
  });
  api.use(authenticate);

  api.route('/tree', treeRoutes);
  api.route('/persons', personRoutes);
  api.route('/unions', unionRoutes);
  api.route('/', adminRoutes);

  // Đăng ký cuối cùng: mọi đường dẫn /api/* chưa khai báo trả 404 dạng JSON.
  api.all('*', (c) => c.json({ error: 'Không tìm thấy' } satisfies ApiError, 404));

  app.route('/api', api);
  return app;
}
