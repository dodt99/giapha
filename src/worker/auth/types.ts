import type { Context } from 'hono';
import type { Role } from '../../shared/api';
import type { Db } from '../db/client';

export type { Role };

/** Người dùng đã đăng nhập và được mời, kèm vai trò. */
export interface AppUser {
  email: string;
  role: Role;
}

export interface AppEnv {
  Bindings: Env;
  Variables: { user: AppUser; db: Db };
}

/** Thông tin tài khoản Google của phiên đăng nhập hiện tại. */
export interface SessionUser {
  email: string;
  name: string;
  image: string | null;
}

/** Nguồn đăng nhập. Bản thật dùng Better Auth + Google; test dùng bản giả lập. */
export interface AuthProvider {
  /** Xử lý các đường dẫn /api/auth/* (đăng nhập, callback Google, đăng xuất…). */
  handle(c: Context<AppEnv>): Promise<Response>;
  /** Tài khoản của phiên hiện tại, null nếu chưa đăng nhập. */
  getSessionUser(c: Context<AppEnv>): Promise<SessionUser | null>;
  /** Tên các secret còn thiếu để đăng nhập được (rỗng là đủ). */
  missingConfig(env: Env): string[];
}
