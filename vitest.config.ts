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
                ADMIN_EMAIL: 'Admin@Example.com',
                BETTER_AUTH_SECRET: 'test-secret-for-vitest-only-0123456789abcdef',
                GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
                GOOGLE_CLIENT_SECRET: 'test-client-secret',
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
