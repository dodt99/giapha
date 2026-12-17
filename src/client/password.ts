/** Bỏ các ký tự dễ nhầm khi đọc qua điện thoại hay chép tay: 0/o, 1/l/i. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/**
 * Mật khẩu ngẫu nhiên để admin gửi cho người mới: 10 ký tự chữ thường và số,
 * chia hai nhóm cho dễ đọc (khoảng 49 bit ngẫu nhiên).
 */
export function randomPassword(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const chars: string[] = [];
  // Lấy mẫu loại bỏ (rejection sampling) để mọi ký tự có xác suất như nhau
  const limit = 256 - (256 % ALPHABET.length);
  while (chars.length < 10) {
    for (const byte of random(16)) {
      if (byte < limit && chars.length < 10) chars.push(ALPHABET[byte % ALPHABET.length]!);
    }
  }
  return `${chars.slice(0, 5).join('')}-${chars.slice(5).join('')}`;
}
