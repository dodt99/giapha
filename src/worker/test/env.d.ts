import type { D1Migration } from 'cloudflare:test';

declare global {
  namespace Cloudflare {
    interface Env {
      /** Migration D1, nạp trong vitest.config.ts để áp dụng trước mỗi test. */
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}
