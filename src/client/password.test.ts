import { describe, expect, it } from 'vitest';
import { PASSWORD_MIN_LENGTH } from '../shared/api';
import { randomPassword } from './password';

describe('randomPassword', () => {
  it('hai nhóm 5 ký tự dễ đọc, đủ độ dài tối thiểu', () => {
    const pw = randomPassword();
    expect(pw).toMatch(/^[a-hjkmnp-z2-9]{5}-[a-hjkmnp-z2-9]{5}$/);
    expect(pw.length).toBeGreaterThanOrEqual(PASSWORD_MIN_LENGTH);
  });

  it('mỗi lần một khác', () => {
    expect(new Set(Array.from({ length: 50 }, () => randomPassword())).size).toBe(50);
  });

  it('bỏ các byte làm lệch phân bố', () => {
    // 248 trở lên bị bỏ (256 - 256 % 31 = 248); 0 → 'a', 31 → 'a', 32 → 'b'
    const bytes = [255, 250, 248, 0, 31, 32, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(randomPassword(() => Uint8Array.from(bytes))).toBe('aabbc-defgh');
  });
});
