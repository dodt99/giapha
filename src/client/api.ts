import type { ApiError } from '../shared/api';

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

/** Gọi `/api{path}`, trả JSON; lỗi HTTP thành ApiRequestError. */
export async function apiFetch<T>(path: string, { method = 'GET', body }: ApiRequest = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiRequestError(0, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  }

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

export const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : 'Có lỗi xảy ra. Hãy thử lại.';
