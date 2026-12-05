import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { invites } from '../db/schema';
import type { Role } from './types';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Vai trò của một email: admin gốc (biến môi trường ADMIN_EMAIL) luôn là admin;
 * các email khác lấy theo danh sách mời; null nếu chưa được mời.
 */
export async function roleForEmail(db: Db, ownerEmail: string | undefined, email: string): Promise<Role | null> {
  const e = normalizeEmail(email);
  if (ownerEmail && e === normalizeEmail(ownerEmail)) return 'admin';
  const row = await db.select({ role: invites.role }).from(invites).where(eq(invites.email, e)).get();
  return row?.role ?? null;
}
