import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          include: ['src/shared/**/*.test.ts', 'src/client/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
        },
      },
      {
        plugins: [
          cloudflareTest(async () => ({
            wrangler: { configPath: './wrangler.jsonc' },
            miniflare: {
              bindings: {
                TEST_MIGRATIONS: await readD1Migrations('./migrations'),
                // Chữ hoa để kiểm tra không phân biệt hoa thường; mật khẩu có dấu để kiểm tra chuẩn hóa Unicode
                ADMIN_USERNAME: 'Admin',
                ADMIN_PASSWORD: 'Mật khẩu gốc 123',
                BETTER_AUTH_SECRET: 'test-secret-for-vitest-only-0123456789abcdef',
              },
            },
          })),
        ],
        test: {
          name: 'worker',
          include: ['src/worker/**/*.test.ts'],
          setupFiles: ['./src/worker/test/setup.ts'],
        },
      },
    ],
  },
});
