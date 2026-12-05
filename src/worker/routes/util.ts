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
