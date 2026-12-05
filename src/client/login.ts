/** Các hàm thuần cho đăng nhập (tách riêng để test). */

const LOGIN_ERRORS: Record<string, string> = {
  not_invited:
    'Email Google này chưa được mời xem gia phả. Hãy nhắn admin của dòng họ thêm email của bạn, hoặc chọn tài khoản Google khác.',
  access_denied: 'Bạn đã hủy đăng nhập Google.',
  state_mismatch: 'Phiên đăng nhập đã hết hạn. Hãy bấm đăng nhập lại.',
  state_not_found: 'Phiên đăng nhập đã hết hạn. Hãy bấm đăng nhập lại.',
  please_restart_the_process: 'Phiên đăng nhập đã hết hạn. Hãy bấm đăng nhập lại.',
  email_not_found: 'Tài khoản Google không cung cấp email nên không đăng nhập được.',
};

/** Câu báo lỗi cho mã lỗi Better Auth gửi về qua `?error=`. */
export function loginErrorMessage(code: string): string {
  return LOGIN_ERRORS[code] ?? `Đăng nhập không thành công (mã lỗi: ${code}). Hãy thử lại.`;
}

const LOGIN_PARAMS = ['error', 'error_description'];

/**
 * Trang quay lại sau khi đăng nhập: đường dẫn hiện tại (bỏ tham số lỗi).
 * Chỉ nhận đường dẫn tương đối trong cùng trang web.
 */
export function returnPath(pathname: string, search: string): string {
  if (!pathname.startsWith('/') || pathname.startsWith('//') || pathname.startsWith('/\\')) return '/';
  const params = new URLSearchParams(search);
  for (const p of LOGIN_PARAMS) params.delete(p);
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
