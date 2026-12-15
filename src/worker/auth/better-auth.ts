import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { betterAuth } from 'better-auth/minimal';
import type { Context } from 'hono';
import type { Db } from '../db/client';
import { account, session, user, verification } from '../db/schema';
import { HttpError } from '../errors';
import { roleForEmail } from './roles';
import type { AppEnv, AuthProvider } from './types';

/** ADMIN_EMAIL cũng bắt buộc: thiếu thì không ai là admin, không ai mời được ai. */
const REQUIRED_SECRETS = ['BETTER_AUTH_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'ADMIN_EMAIL'] as const;

export function missingAuthConfig(env: Env): string[] {
  return REQUIRED_SECRETS.filter((key) => !env[key]?.trim());
}

/** Mã lỗi khi email chưa được mời; trang đăng nhập nhận qua ?error=not_invited. */
export const NOT_INVITED_ERROR = 'not_invited';

/**
 * Tạo Better Auth cho một request. Worker chỉ đọc được biến môi trường và D1
 * trong lúc xử lý request nên không tạo sẵn ở cấp module.
 */
export function createAuth(env: Env, db: Db, baseURL: string) {
  return betterAuth({
    appName: 'Gia phả',
    baseURL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: { user, session, account, verification },
      // D1 không hỗ trợ transaction tương tác
      transaction: false,
    }),
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        prompt: 'select_account',
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 ngày
      updateAge: 60 * 60 * 24, // gia hạn mỗi ngày khi còn dùng
      // Lưu tạm phiên trong cookie đã ký 5 phút để bớt đọc D1
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    databaseHooks: {
      user: {
        create: {
          // Chỉ tạo tài khoản cho email đã được mời (hoặc admin gốc).
          before: async (newUser) => {
            if (!(await roleForEmail(db, env.ADMIN_EMAIL, newUser.email))) {
              throw new APIError('FORBIDDEN', {
                code: NOT_INVITED_ERROR,
                message: 'Email chưa được mời',
              });
            }
          },
        },
      },
    },
    // Lỗi đăng nhập (kể cả lỗi trước khi biết trang gọi) quay về trang chủ kèm ?error=mã_lỗi
    onAPIError: { errorURL: '/' },
    advanced: {
      // Better Auth tự tắt kiểm tra Origin khi NODE_ENV=test; luôn bật để test giống thật.
      disableOriginCheck: false,
    },
    telemetry: { enabled: false },
  });
}

const originOf = (c: Context<AppEnv>) => new URL(c.req.url).origin;

export const betterAuthProvider: AuthProvider = {
  missingConfig: missingAuthConfig,

  async handle(c) {
    const missing = missingAuthConfig(c.env);
    if (missing.length > 0) {
      throw new HttpError(500, `Chưa cấu hình đăng nhập (thiếu ${missing.join(', ')}). Xem docs/huong-dan-trien-khai.md`);
    }
    return createAuth(c.env, c.var.db, originOf(c)).handler(c.req.raw);
  },

  async getSessionUser(c) {
    if (missingAuthConfig(c.env).length > 0) return null;
    const result = await createAuth(c.env, c.var.db, originOf(c)).api.getSession({ headers: c.req.raw.headers });
    if (!result) return null;
    return { email: result.user.email, name: result.user.name, image: result.user.image ?? null };
  },
};
