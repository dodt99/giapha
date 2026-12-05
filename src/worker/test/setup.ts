import { applyD1Migrations, reset } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeEach } from 'vitest';

// Mỗi test bắt đầu với database trống đã chạy migration, có sẵn một người xem được mời.
beforeEach(async () => {
  await reset();
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  await env.DB.prepare('INSERT INTO invites (email, role, invited_at, invited_by) VALUES (?, ?, ?, ?)')
    .bind('viewer@example.com', 'viewer', 0, 'setup')
    .run();
});
