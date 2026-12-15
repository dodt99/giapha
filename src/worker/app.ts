import { Hono } from 'hono';
import type { ApiError, HealthResponse, MeResponse } from '../shared/api';
import { authenticate, roleForEmail, type AppEnv, type AuthProvider } from './auth';
import { createDb } from './db/client';
import { HttpError } from './errors';
import { adminRoutes } from './routes/admin';
import { backupRoutes } from './routes/backups';
import { calendarFeed, calendarLinkRoutes } from './routes/calendar';
import { inviteRoutes } from './routes/invites';
import { personRoutes } from './routes/persons';
import { relativeRoutes } from './routes/relatives';
import { treeRoutes } from './routes/tree';
import { unionRoutes } from './routes/unions';

export interface AppDeps {
  /** Nguồn đăng nhập: Better Auth + Google khi chạy thật, bản giả lập khi test. */
  auth: AuthProvider;
}

export function createApp({ auth }: AppDeps) {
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

  api.use(async (c, next) => {
    c.set('db', createDb(c.env.DB));
    await next();
  });

  // ----- Không cần đăng nhập -----

  /** Kiểm tra sau khi triển khai: D1 đã có bảng chưa, đã khai báo đủ secret chưa, có kho sao lưu không. */
  api.get('/health', async (c) => {
    c.header('Cache-Control', 'no-store');
    let database: HealthResponse['database'] = 'ok';
    try {
      await c.env.DB.prepare('SELECT data_version FROM meta WHERE id = 1').first();
    } catch (err) {
      database = /no such table/i.test(String(err)) ? 'not-migrated' : 'error';
      if (database === 'error') console.error(err);
    }
    const missingSecrets = auth.missingConfig(c.env);
    const ok = database === 'ok' && missingSecrets.length === 0;
    const body: HealthResponse = { ok, database, missingSecrets, backups: Boolean((c.env as Partial<Env>).BACKUPS) };
    return c.json(body, ok ? 200 : 503);
  });

  /** Đăng nhập Google, callback, đăng xuất… do Better Auth xử lý. */
  api.on(['GET', 'POST'], '/auth/*', (c) => auth.handle(c));

  /** Ai đang đăng nhập. `role` null: đã đăng nhập Google nhưng email chưa được mời. */
  api.get('/me', async (c) => {
    c.header('Cache-Control', 'private, no-store');
    const sessionUser = await auth.getSessionUser(c);
    if (!sessionUser) return c.json({ user: null } satisfies MeResponse);
    const role = await roleForEmail(c.var.db, c.env.ADMIN_EMAIL, sessionUser.email);
    return c.json({ user: { ...sessionUser, role } } satisfies MeResponse);
  });

  // ----- Cần đăng nhập và đã được mời -----

  api.use(authenticate(auth));

  api.route('/me/calendar-token', calendarLinkRoutes);
  api.route('/tree', treeRoutes);
  api.route('/persons', personRoutes);
  api.route('/unions', unionRoutes);
  api.route('/relatives', relativeRoutes);
  api.route('/invites', inviteRoutes);
  api.route('/backups', backupRoutes);
  api.route('/', adminRoutes);

  // Đăng ký cuối cùng: mọi đường dẫn /api/* chưa khai báo trả 404 dạng JSON.
  api.all('*', (c) => c.json({ error: 'Không tìm thấy' } satisfies ApiError, 404));

  app.route('/api', api);

  /** Lịch ngày giỗ cho ứng dụng lịch: không cần đăng nhập, xác thực bằng token trong đường dẫn. */
  app.get('/cal/:file', calendarFeed);

  return app;
}
