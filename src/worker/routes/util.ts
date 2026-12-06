import type { Context } from 'hono';
import { badRequest } from '../errors';

/** Đọc body JSON; body không phải JSON hợp lệ thì trả lỗi 400. */
export async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw badRequest('Dữ liệu gửi lên không phải JSON hợp lệ');
  }
}

/** Cloudflare có thể đổi ETag thành dạng yếu (W/"…") khi nén, nên so sánh bỏ tiền tố W/. */
export function matchesEtag(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  return header.split(',').some((t) => t.trim().replace(/^W\//, '') === etag);
}
