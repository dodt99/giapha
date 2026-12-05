// Khai báo kiểu cho `exports` của module chính (dùng trong test: exports.default.fetch).
declare global {
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: typeof import('./index');
    }
  }
}

export {};
