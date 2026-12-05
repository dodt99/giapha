import { describe, expect, it } from 'vitest';
import { normalizeVietnamese, searchByText } from './search';

describe('normalizeVietnamese', () => {
  it.each([
    ['Nguyễn Văn Đức', 'nguyen van duc'],
    ['  TRẦN   thị   Ánh  ', 'tran thi anh'],
    ['Đặng Hữu Phước', 'dang huu phuoc'],
    ['Lê Thị Hoà', 'le thi hoa'],
  ])('%s → %s', (input, output) => {
    expect(normalizeVietnamese(input)).toBe(output);
  });

  it('chuỗi tổ hợp (NFD) và dựng sẵn (NFC) cho cùng kết quả', () => {
    const nfc = 'Nguyễn'.normalize('NFC');
    const nfd = 'Nguyễn'.normalize('NFD');
    expect(normalizeVietnamese(nfc)).toBe(normalizeVietnamese(nfd));
  });
});

describe('searchByText', () => {
  const people = [
    { name: 'Trần Văn An', alias: null },
    { name: 'Nguyễn Văn Anh', alias: 'ông Cả' },
    { name: 'Nguyễn Thị Lan', alias: null },
    { name: 'Lê Văn Nguyên', alias: null },
  ];
  const fields = (p: (typeof people)[number]) => [p.name, p.alias];

  it('gõ không dấu vẫn tìm được, ưu tiên tên bắt đầu bằng từ khóa', () => {
    expect(searchByText(people, 'nguyen', fields).map((p) => p.name)).toEqual([
      'Nguyễn Văn Anh',
      'Nguyễn Thị Lan',
      'Lê Văn Nguyên',
    ]);
  });

  it('nhiều từ: mọi từ phải có mặt', () => {
    expect(searchByText(people, 'van an', fields).map((p) => p.name)).toEqual([
      'Trần Văn An',
      'Nguyễn Văn Anh',
    ]);
  });

  it('tìm theo tên thường gọi', () => {
    expect(searchByText(people, 'ông cả', fields).map((p) => p.name)).toEqual(['Nguyễn Văn Anh']);
  });

  it('từ khóa rỗng → không có kết quả; giới hạn số kết quả', () => {
    expect(searchByText(people, '   ', fields)).toEqual([]);
    expect(searchByText(people, 'van', fields, 2)).toHaveLength(2);
  });
});
