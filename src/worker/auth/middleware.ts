import type { Context, MiddlewareHandler } from 'hono';
import { HttpError } from '../errors';
import { isOwner, normalizeUsername } from './roles';
import type { AppEnv, AppUser, AuthProvider } from './types';

/** Người đang đăng nhập kèm vai trò (admin gốc luôn là admin); null nếu chưa đăng nhập. */
export async function currentUser(provider: AuthProvider, c: Context<AppEnv>) {
  const sessionUser = await provider.getSessionUser(c);
  if (!sessionUser) return null;
  const role = isOwner(c.env, sessionUser.username) ? 'admin' : sessionUser.role;
  if (!role) return null;
  return { ...sessionUser, username: normalizeUsername(sessionUser.username), role };
}

/** Bắt buộc đăng nhập; đặt `c.var.user`. */
export function authenticate(provider: AuthProvider): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = await currentUser(provider, c);
    if (!user) throw new HttpError(401, 'Chưa đăng nhập');
    c.set('user', { username: user.username, role: user.role } satisfies AppUser);
    await next();
  };
}

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.var.user.role !== 'admin') {
    throw new HttpError(403, 'Chỉ admin mới được thay đổi dữ liệu');
  }
  await next();
};
