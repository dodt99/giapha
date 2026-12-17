/**
 * Băm và kiểm tra mật khẩu bằng PBKDF2-SHA256 của Web Crypto (chạy sẵn trong
 * Workers, không tốn thêm thư viện).
 *
 * Không dùng scrypt mặc định của Better Auth: mỗi lần băm tốn khoảng 65 ms CPU,
 * quá giới hạn 10 ms CPU mỗi request của gói Workers miễn phí. Số vòng lặp lưu
 * trong từng chuỗi băm nên sau này tăng được mà mật khẩu cũ vẫn dùng được
 * (Workers cho tối đa 100.000 vòng).
 */

/** Khoảng 6–7 ms CPU mỗi lần băm, chừa chỗ cho phần việc khác của request đăng nhập. */
export const PBKDF2_ITERATIONS = 50_000;
const PREFIX = 'pbkdf2-sha256';
const SALT_BYTES = 16;
const KEY_BITS = 256;

/** Đánh dấu mật khẩu của admin gốc: không lưu trong D1 mà lấy từ secret ADMIN_PASSWORD. */
const OWNER_MARK = 'admin-password-secret:';

const encoder = new TextEncoder();

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0));

/**
 * Chuẩn hóa Unicode: cùng một chữ có dấu tiếng Việt có thể được bàn phím gõ ra
 * theo hai cách (dựng sẵn hoặc tổ hợp), phải coi là một.
 */
const normalize = (password: string) => password.normalize('NFKC');

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(normalize(password)), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    KEY_BITS,
  );
  return new Uint8Array(bits);
}

/** So sánh hai dãy byte cùng độ dài mà không lộ vị trí khác nhau qua thời gian chạy. */
function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

/** So sánh hai chuỗi bí mật: băm SHA-256 trước để độ dài cũng không lộ. */
async function equalSecrets(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all(
    [a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(normalize(s))))),
  );
  return equalBytes(ha!, hb!);
}

/** Chuỗi băm dạng `pbkdf2-sha256$<số vòng>$<salt base64>$<khóa base64>`. */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const key = await derive(password, salt, PBKDF2_ITERATIONS);
  return [PREFIX, PBKDF2_ITERATIONS, toBase64(salt), toBase64(key)].join('$');
}

/** Giá trị cột mật khẩu của admin gốc: chỉ khớp khi tên đăng nhập vẫn là ADMIN_USERNAME. */
export const ownerPasswordMark = (username: string) => `${OWNER_MARK}${username}`;

export interface OwnerCredentials {
  /** ADMIN_USERNAME đã chuẩn hóa (chữ thường). */
  username: string;
  /** ADMIN_PASSWORD. */
  password: string;
}

/**
 * Kiểm tra mật khẩu với chuỗi đã lưu. Tài khoản admin gốc lưu dấu hiệu thay cho
 * chuỗi băm và được so với ADMIN_PASSWORD; nếu đã đổi ADMIN_USERNAME sang tên
 * khác thì tài khoản cũ không đăng nhập bằng ADMIN_PASSWORD được nữa.
 */
export async function verifyPassword(stored: string, password: string, owner: OwnerCredentials | null): Promise<boolean> {
  if (stored.startsWith(OWNER_MARK)) {
    if (!owner?.password || stored !== ownerPasswordMark(owner.username)) return false;
    return equalSecrets(password, owner.password);
  }
  const [prefix, iterationsText, saltText, keyText] = stored.split('$');
  const iterations = Number(iterationsText);
  if (prefix !== PREFIX || !Number.isSafeInteger(iterations) || iterations < 1 || !saltText || !keyText) return false;
  const expected = fromBase64(keyText);
  const actual = await derive(password, fromBase64(saltText), iterations);
  return equalBytes(actual, expected);
}
