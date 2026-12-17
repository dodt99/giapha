import { applyD1Migrations, reset } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeEach } from 'vitest';

// Mỗi test bắt đầu với database trống đã chạy migration, có sẵn một tài khoản chỉ xem
// (tên đăng nhập "viewer", chưa có mật khẩu; test đăng nhập thật tự tạo tài khoản có mật khẩu).
beforeEach(async () => {
  await reset();
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  await env.DB.prepare(
    'INSERT INTO auth_user (id, name, email, email_verified, username, role, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, 0, 0)',
  )
    .bind('viewer-id', 'Người xem', 'viewer@giapha.invalid', 'viewer', 'viewer')
    .run();
});
