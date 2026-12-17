import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { user } from '../db/schema';
import type { Role } from './types';

/** Tên đăng nhập lưu chữ thường, bỏ khoảng trắng hai đầu (giống plugin username của Better Auth). */
export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

/** Tên đăng nhập của admin gốc (ADMIN_USERNAME), null nếu chưa khai báo. */
export function ownerUsername(env: { ADMIN_USERNAME?: string }): string | null {
  const name = env.ADMIN_USERNAME?.trim();
  return name ? normalizeUsername(name) : null;
}

export function isOwner(env: { ADMIN_USERNAME?: string }, username: string): boolean {
  return normalizeUsername(username) === ownerUsername(env);
}

/**
 * Vai trò của một tài khoản: admin gốc (ADMIN_USERNAME) luôn là admin; tài
 * khoản khác lấy theo cột `role`; null nếu không có tài khoản này.
 */
export async function roleForUsername(db: Db, env: { ADMIN_USERNAME?: string }, username: string): Promise<Role | null> {
  if (isOwner(env, username)) return 'admin';
  const row = await db
    .select({ role: user.role })
    .from(user)
    .where(eq(user.username, normalizeUsername(username)))
    .get();
  return row?.role ?? null;
}
