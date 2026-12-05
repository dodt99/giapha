import type { MiddlewareHandler } from 'hono';
import type { Db } from './db/client';
import { HttpError } from './errors';

export type Role = 'admin' | 'viewer';

export interface AppUser {
  email: string;
  role: Role;
}

export interface AppEnv {
  Bindings: Env;
  Variables: { user: AppUser; db: Db };
}

/** Middleware xác định người dùng (đặt `c.var.user`) hoặc trả lỗi 401. */
export type Authenticator = MiddlewareHandler<AppEnv>;

/**
 * Tạm thời cho đến bước 4 (đăng nhập Google): chưa ai đăng nhập được, mọi API
 * cần đăng nhập đều trả 401.
 */
export const authenticateNotConfigured: Authenticator = async () => {
  throw new HttpError(401, 'Chưa đăng nhập');
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.var.user.role !== 'admin') {
    throw new HttpError(403, 'Chỉ admin mới được thay đổi dữ liệu');
  }
  await next();
};
