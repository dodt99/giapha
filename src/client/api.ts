import type { ApiError } from '../shared/api';
import { reportServerReachable } from './offline/network';

/** Lỗi khi gọi API; `message` là câu tiếng Việt hiển thị được cho người dùng. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly issues: ApiError['issues'];

  constructor(status: number, message: string, issues?: ApiError['issues']) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.issues = issues;
  }
}

export interface ApiRequest {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    const res = await fetch(`/api${path}`, init);
    reportServerReachable(true);
    return res;
  } catch {
    reportServerReachable(false);
    throw new ApiRequestError(0, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  }
}

async function readResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // Không phải JSON (ví dụ trang lỗi của hệ thống)
  }
  if (!res.ok) {
    // API của mình trả { error }, Better Auth trả { message, code }
    const err = (json ?? {}) as Partial<ApiError> & { message?: string };
    const message = err.error ?? err.message ?? `Máy chủ báo lỗi (mã ${res.status}). Hãy thử lại sau.`;
    throw new ApiRequestError(res.status, message, err.issues);
  }
  return json as T;
}

/** Gọi `/api{path}`, trả JSON; lỗi HTTP thành ApiRequestError. */
export async function apiFetch<T>(path: string, { method = 'GET', body }: ApiRequest = {}): Promise<T> {
  const res = await send(path, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return readResponse<T>(res);
}

/**
 * GET kèm `If-None-Match`: trả `null` nếu máy chủ báo 304 (bản đang có vẫn mới nhất).
 * Gửi tiêu đề này thì trình duyệt bỏ qua bộ nhớ đệm HTTP và trả nguyên 304 cho mình.
 */
export async function apiFetchIfChanged<T>(path: string, etag: string | undefined): Promise<T | null> {
  const res = await send(path, { headers: etag ? { 'if-none-match': etag } : undefined });
  if (res.status === 304) return null;
  return readResponse<T>(res);
}

export const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : 'Có lỗi xảy ra. Hãy thử lại.';
