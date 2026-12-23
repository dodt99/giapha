import { describe, expect, it } from 'vitest';
import { formatDateTime, initialOf } from './format';

describe('formatDateTime', () => {
  it('giờ:phút ngày dd/mm/yyyy theo giờ máy', () => {
    expect(formatDateTime(new Date(2026, 11, 5, 8, 5))).toBe('08:05 ngày 05/12/2026');
    expect(formatDateTime(new Date(2027, 0, 31, 23, 59).getTime())).toBe('23:59 ngày 31/01/2027');
  });
});

describe('initialOf', () => {
  it('lấy chữ đầu của tên, bỏ phần trong ngoặc, có dấu vẫn đúng', () => {
    expect(initialOf('Nguyễn Văn An')).toBe('A');
    expect(initialOf('  Trần Thị ánh ')).toBe('Á');
    expect(initialOf('Đức')).toBe('Đ');
    expect(initialOf('Lê Thị (chưa')).toBe('T');
    expect(initialOf('?')).toBe('?');
  });
});
