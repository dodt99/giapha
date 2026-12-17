// Khai báo kiểu cho `exports` của module chính (dùng trong test: exports.default.fetch)
// và các secret (đặt bằng `wrangler secret put`, khi chạy trên máy thì trong .dev.vars).
interface AuthSecrets {
  /** Chuỗi ngẫu nhiên ≥ 32 ký tự để ký cookie phiên đăng nhập. */
  BETTER_AUTH_SECRET: string;
  /** Tên đăng nhập của admin gốc: luôn có quyền admin, không sửa hay xóa được từ giao diện. */
  ADMIN_USERNAME: string;
  /** Mật khẩu của admin gốc (đổi bằng `wrangler secret put ADMIN_PASSWORD`). */
  ADMIN_PASSWORD: string;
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
