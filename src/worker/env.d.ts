// Khai báo kiểu cho `exports` của module chính (dùng trong test: exports.default.fetch)
// và các secret (đặt bằng `wrangler secret put`, khi chạy trên máy thì trong .dev.vars).
interface AuthSecrets {
  /** Chuỗi ngẫu nhiên ≥ 32 ký tự để ký cookie phiên đăng nhập. */
  BETTER_AUTH_SECRET: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  /** Email của admin gốc: luôn có quyền admin, không cần mời. */
  ADMIN_EMAIL: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface Env extends AuthSecrets {}
  namespace Cloudflare {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface Env extends AuthSecrets {}
    interface GlobalProps {
      mainModule: typeof import('./index');
    }
  }
}

export {};
