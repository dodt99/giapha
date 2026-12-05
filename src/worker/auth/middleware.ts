import type { MiddlewareHandler } from 'hono';
import { HttpError } from '../errors';
import { normalizeEmail, roleForEmail } from './roles';
import type { AppEnv, AuthProvider } from './types';

/** Bắt buộc đăng nhập và đã được mời; đặt `c.var.user`. */
export function authenticate(provider: AuthProvider): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const sessionUser = await provider.getSessionUser(c);
    if (!sessionUser) throw new HttpError(401, 'Chưa đăng nhập');
    const role = await roleForEmail(c.var.db, c.env.ADMIN_EMAIL, sessionUser.email);
    if (!role) throw new HttpError(403, 'Tài khoản này chưa được mời xem gia phả');
    c.set('user', { email: normalizeEmail(sessionUser.email), role });
    await next();
  };
}

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.var.user.role !== 'admin') {
    throw new HttpError(403, 'Chỉ admin mới được thay đổi dữ liệu');
  }
  await next();
};
