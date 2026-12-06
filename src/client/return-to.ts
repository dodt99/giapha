/**
 * Quay lại phả đồ sau khi thêm/sửa người từ phả đồ: tham số `?ve=` mang đường
 * dẫn trang phả đồ. Chỉ nhận đường dẫn phả đồ trong app để không bị lợi dụng
 * chuyển hướng ra trang ngoài.
 */
export const RETURN_PARAM = 've';

export function safeReturnPath(value: string | null): string | null {
  if (!value || !/^\/pha-do(\/|\?|$)/.test(value) || value.includes('//') || value.includes('\\')) return null;
  return value;
}

/** Đường dẫn quay lại, kèm `?nguoi=` để phả đồ đưa người vừa thêm/sửa vào giữa. */
export function returnPathWithFocus(value: string | null, personId: string): string | null {
  const path = safeReturnPath(value);
  if (!path) return null;
  const url = new URL(path, 'http://app.invalid');
  url.searchParams.set('nguoi', personId);
  return url.pathname + url.search;
}

/** Thêm `?ve=` (đường dẫn hiện tại) vào một liên kết. */
export function withReturn(to: string, current: string): string {
  const url = new URL(to, 'http://app.invalid');
  url.searchParams.set(RETURN_PARAM, current);
  return url.pathname + url.search;
}
