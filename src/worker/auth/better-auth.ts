import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthMiddleware } from 'better-auth/api';
import { betterAuth } from 'better-auth/minimal';
import { username } from 'better-auth/plugins/username';
import { and, eq } from 'drizzle-orm';
import type { Context } from 'hono';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, type ApiError, type Role } from '../../shared/api';
import type { Db } from '../db/client';
import { account, rateLimit, session, user, verification } from '../db/schema';
import { HttpError } from '../errors';
import { hashPassword, ownerPasswordMark, verifyPassword, type OwnerCredentials } from './password';
import { isOwner, normalizeUsername, ownerUsername } from './roles';
import type { AppEnv, AuthProvider } from './types';

/** Thiếu ADMIN_USERNAME hoặc ADMIN_PASSWORD thì không ai là admin, không ai tạo được tài khoản cho ai. */
const REQUIRED_SECRETS = ['BETTER_AUTH_SECRET', 'ADMIN_USERNAME', 'ADMIN_PASSWORD'] as const;

export function missingAuthConfig(env: Env): string[] {
  return REQUIRED_SECRETS.filter((key) => !env[key]?.trim());
}

/** Better Auth bắt buộc mỗi tài khoản có email; `.invalid` là đuôi dành riêng, không bao giờ gửi thư được. */
export const placeholderEmail = (name: string) => `${name}@giapha.invalid`;

/** Các đường dẫn /api/auth/* giao diện dùng; mọi đường dẫn khác của Better Auth bị chặn. */
const ALLOWED_PATHS = new Set(['/sign-in/username', '/sign-out', '/change-password']);

/**
 * Tạo (hoặc sửa lại) tài khoản admin gốc trong D1 trước khi Better Auth kiểm tra
 * đăng nhập: cột mật khẩu chứa dấu hiệu "lấy từ ADMIN_PASSWORD" thay cho chuỗi
 * băm, nên đổi secret là đổi được mật khẩu, kể cả khi quên.
 */
async function ensureOwnerAccount(db: Db, name: string): Promise<void> {
  const mark = ownerPasswordMark(name);
  const now = new Date();
  const existing = await db.select({ id: user.id }).from(user).where(eq(user.username, name)).get();
  if (!existing) {
    const userId = crypto.randomUUID();
    await db.batch([
      db.insert(user).values({
        id: userId,
        name,
        email: placeholderEmail(name),
        username: name,
        role: 'admin',
        createdAt: now,
        updatedAt: now,
      }),
      db.insert(account).values({
        id: crypto.randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: mark,
        createdAt: now,
        updatedAt: now,
      }),
    ]);
    return;
  }
  const credential = await db
    .select({ id: account.id, password: account.password })
    .from(account)
    .where(and(eq(account.userId, existing.id), eq(account.providerId, 'credential')))
    .get();
  if (!credential) {
    await db.insert(account).values({
      id: crypto.randomUUID(),
      accountId: existing.id,
      providerId: 'credential',
      userId: existing.id,
      password: mark,
      createdAt: now,
      updatedAt: now,
    });
  } else if (credential.password !== mark) {
    await db.update(account).set({ password: mark, updatedAt: now }).where(eq(account.id, credential.id));
  }
}

/**
 * Tạo Better Auth cho một request. Worker chỉ đọc được biến môi trường và D1
 * trong lúc xử lý request nên không tạo sẵn ở cấp module.
 */
export function createAuth(env: Env, db: Db, baseURL: string) {
  const ownerName = ownerUsername(env);
  const owner: OwnerCredentials | null = ownerName ? { username: ownerName, password: env.ADMIN_PASSWORD } : null;

  return betterAuth({
    appName: 'Gia phả',
    baseURL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: { user, session, account, verification, rateLimit },
      // D1 không hỗ trợ transaction tương tác
      transaction: false,
    }),
    emailAndPassword: {
      // Không đăng nhập bằng email, không tự đăng ký: admin tạo tài khoản ở trang Người dùng.
      enabled: false,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      password: {
        hash: hashPassword,
        verify: ({ hash, password }) => verifyPassword(hash, password, owner),
      },
    },
    plugins: [username({ displayUsername: false })],
    user: {
      additionalFields: {
        role: { type: 'string', required: false, defaultValue: 'viewer', input: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 ngày
      updateAge: 60 * 60 * 24, // gia hạn mỗi ngày khi còn dùng
      // Không lưu tạm phiên trong cookie: xóa tài khoản, đặt lại mật khẩu hay đổi quyền có hiệu lực ngay.
      cookieCache: { enabled: false },
    },
    rateLimit: {
      enabled: true,
      // Lưu trong D1 vì Worker có nhiều bản chạy song song, bộ nhớ không dùng chung.
      storage: 'database',
      customRules: {
        // Mỗi địa chỉ IP thử đăng nhập tối đa 10 lần, sau đó chờ 5 phút.
        '/sign-in/username': { window: 300, max: 10 },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-in/username' || !ownerName) return;
        const body = ctx.body as { username?: unknown } | undefined;
        if (typeof body?.username === 'string' && normalizeUsername(body.username) === ownerName) {
          await ensureOwnerAccount(db, ownerName);
        }
      }),
    },
    advanced: {
      // Better Auth tự tắt kiểm tra Origin khi NODE_ENV=test; luôn bật để test giống thật.
      disableOriginCheck: false,
      // Cloudflare cho biết địa chỉ IP thật của người dùng qua header này (dùng cho rate limit).
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
    },
    telemetry: { enabled: false },
  });
}

const originOf = (c: Context<AppEnv>) => new URL(c.req.url).origin;

/** Câu báo lỗi tiếng Việt cho mã lỗi của Better Auth. */
const AUTH_ERRORS: Record<string, string> = {
  INVALID_USERNAME_OR_PASSWORD: 'Sai tên đăng nhập hoặc mật khẩu.',
  USERNAME_TOO_SHORT: 'Sai tên đăng nhập hoặc mật khẩu.',
  USERNAME_TOO_LONG: 'Sai tên đăng nhập hoặc mật khẩu.',
  INVALID_USERNAME:
    'Tên đăng nhập chỉ gồm chữ cái không dấu, chữ số, dấu chấm và dấu gạch dưới. Kiểm tra lại rồi thử lại.',
  INVALID_PASSWORD: 'Mật khẩu hiện tại không đúng.',
  PASSWORD_TOO_SHORT: `Mật khẩu mới cần ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`,
  PASSWORD_TOO_LONG: `Mật khẩu dài quá (tối đa ${PASSWORD_MAX_LENGTH} ký tự).`,
  VALIDATION_ERROR: 'Dữ liệu không hợp lệ.',
  UNAUTHORIZED: 'Chưa đăng nhập.',
  INVALID_ORIGIN: 'Yêu cầu bị chặn vì không gửi từ trang gia phả.',
  MISSING_OR_NULL_ORIGIN: 'Yêu cầu bị chặn vì không gửi từ trang gia phả.',
};

/** Đổi lỗi của Better Auth ({ code, message } tiếng Anh) sang dạng lỗi của API này ({ error } tiếng Việt). */
async function translateError(res: Response): Promise<Response> {
  if (res.ok || res.status === 304) return res;
  let body: { code?: string; message?: string };
  try {
    body = await res.clone().json();
  } catch {
    // Không phải JSON: giữ nguyên
    return res;
  }
  const error =
    res.status === 429
      ? 'Thử đăng nhập quá nhiều lần. Hãy chờ vài phút rồi thử lại.'
      : ((body.code && AUTH_ERRORS[body.code]) ?? body.message ?? 'Đăng nhập không thành công. Hãy thử lại.');
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  headers.set('content-type', 'application/json');
  return new Response(JSON.stringify({ error } satisfies ApiError), { status: res.status, headers });
}

export const betterAuthProvider: AuthProvider = {
  missingConfig: missingAuthConfig,

  async handle(c) {
    const missing = missingAuthConfig(c.env);
    if (missing.length > 0) {
      throw new HttpError(500, `Chưa cấu hình đăng nhập (thiếu ${missing.join(', ')}). Xem docs/huong-dan-trien-khai.md`);
    }
    const path = c.req.path.replace(/^\/api\/auth/, '');
    if (!ALLOWED_PATHS.has(path)) throw new HttpError(404, 'Không tìm thấy');
    if (path === '/change-password') {
      const me = await betterAuthProvider.getSessionUser(c);
      if (me && isOwner(c.env, me.username)) {
        throw new HttpError(
          400,
          'Mật khẩu của admin gốc là secret ADMIN_PASSWORD, đổi bằng lệnh `npx wrangler secret put ADMIN_PASSWORD` (xem docs/huong-dan-trien-khai.md).',
        );
      }
    }
    return translateError(await createAuth(c.env, c.var.db, originOf(c)).handler(c.req.raw));
  },

  async getSessionUser(c) {
    if (missingAuthConfig(c.env).length > 0) return null;
    const result = await createAuth(c.env, c.var.db, originOf(c)).api.getSession({ headers: c.req.raw.headers });
    if (!result?.user.username) return null;
    return { username: result.user.username, name: result.user.name, role: (result.user.role as Role) ?? null };
  },
};
