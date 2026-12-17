import type { Context } from 'hono';
import type { Role } from '../../shared/api';
import type { Db } from '../db/client';

export type { Role };

/** Người dùng đã đăng nhập, kèm vai trò. */
export interface AppUser {
  /** Tên đăng nhập, chữ thường. */
  username: string;
  role: Role;
}

export interface AppEnv {
  Bindings: Env;
  Variables: { user: AppUser; db: Db };
}

/** Tài khoản của phiên đăng nhập hiện tại. */
export interface SessionUser {
  username: string;
  /** Tên hiển thị. */
  name: string;
  /** Vai trò lưu trong tài khoản (chưa tính admin gốc); null nếu tài khoản không còn. */
  role: Role | null;
}

/** Nguồn đăng nhập. Bản thật dùng Better Auth; test dùng bản giả lập. */
export interface AuthProvider {
  /** Xử lý các đường dẫn /api/auth/* (đăng nhập, đăng xuất, đổi mật khẩu). */
  handle(c: Context<AppEnv>): Promise<Response>;
  /** Tài khoản của phiên hiện tại, null nếu chưa đăng nhập. */
  getSessionUser(c: Context<AppEnv>): Promise<SessionUser | null>;
  /** Tên các secret còn thiếu để đăng nhập được (rỗng là đủ). */
  missingConfig(env: Env): string[];
}
