import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from 'zod';
import type { ApiError } from '../shared/api';

/** Lỗi có mã HTTP và thông báo tiếng Việt để trả về cho người dùng. */
export class HttpError extends Error {
  readonly status: ContentfulStatusCode;
  readonly issues?: ApiError['issues'];

  constructor(status: ContentfulStatusCode, message: string, issues?: ApiError['issues']) {
    super(message);
    this.status = status;
    this.issues = issues;
  }
}

export const notFound = (what: string) => new HttpError(404, `Không tìm thấy ${what}`);
export const conflict = (message: string) => new HttpError(409, message);
export const badRequest = (message: string) => new HttpError(400, message);

/** Kiểm tra dữ liệu theo schema; sai thì ném lỗi 400 kèm danh sách lỗi từng trường. */
export function parseInput<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  throw new HttpError(400, 'Dữ liệu không hợp lệ', issues);
}
