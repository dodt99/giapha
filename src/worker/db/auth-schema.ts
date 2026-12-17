/**
 * Bảng của Better Auth (đăng nhập bằng tên đăng nhập và mật khẩu). Khớp với
 * schema lõi của Better Auth (better-auth/db getAuthTables) cộng cột `username`
 * của plugin username và cột `role` của app; tên bảng có tiền tố auth_ cho dễ
 * phân biệt.
 */
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date()),
};

export const user = sqliteTable('auth_user', {
  id: text('id').primaryKey(),
  /** Tên hiển thị. */
  name: text('name').notNull(),
  /** Better Auth bắt buộc có email; app không dùng email nên điền `<tên đăng nhập>@giapha.invalid`. */
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  /** Tên đăng nhập, chữ thường (plugin username của Better Auth). */
  username: text('username').unique(),
  role: text('role', { enum: ['admin', 'viewer'] })
    .notNull()
    .default('viewer'),
  ...timestamps,
});

export const session = sqliteTable(
  'auth_session',
  {
    id: text('id').primaryKey(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    token: text('token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (t) => [index('auth_session_user_idx').on(t.userId)],
);

export const account = sqliteTable(
  'auth_account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
    scope: text('scope'),
    password: text('password'),
    ...timestamps,
  },
  (t) => [index('auth_account_user_idx').on(t.userId)],
);

export const verification = sqliteTable(
  'auth_verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    ...timestamps,
  },
  (t) => [index('auth_verification_identifier_idx').on(t.identifier)],
);

/** Đếm số lần thử đăng nhập theo địa chỉ IP (rate limit của Better Auth, lưu trong D1). */
export const rateLimit = sqliteTable('auth_rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: integer('last_request').notNull(),
});
