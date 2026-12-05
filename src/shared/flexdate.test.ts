import { describe, expect, it } from 'vitest';
import {
  approxSolarYear,
  flexDateSchema,
  flexDateWarning,
  flexSortKey,
  flexToLunar,
  flexToSolar,
  formatFlexDate,
  formatFlexDateWithEquivalent,
  type FlexDate,
} from './flexdate';

describe('flexDateSchema', () => {
  it.each<FlexDate>([
    { cal: 'solar', y: 1945, m: 8, d: 15 },
    { cal: 'solar', y: 1850, qual: 'about' },
    { cal: 'lunar', m: 3, d: 12 },
    { cal: 'lunar', y: 2023, m: 2, d: 30, leap: true },
    { cal: 'solar', m: 2, d: 29 },
  ])('hợp lệ: %o', (fd) => {
    expect(flexDateSchema.safeParse(fd).success).toBe(true);
  });

  it.each([
    [{ cal: 'solar' }, 'Cần có ít nhất năm'],
    [{ cal: 'solar', y: 1945, d: 3 }, 'Có ngày thì phải có tháng'],
    [{ cal: 'solar', y: 1945, m: 3, leap: true }, 'Tháng nhuận chỉ có ở âm lịch'],
    [{ cal: 'lunar', y: 1945, leap: true }, 'Tháng nhuận phải ghi rõ tháng'],
    [{ cal: 'solar', y: 2023, m: 2, d: 29 }, 'Tháng 2 không có ngày 29'],
    [{ cal: 'solar', m: 4, d: 31 }, 'Tháng 4 không có ngày 31'],
    [{ cal: 'lunar', m: 4, d: 31 }, 'Tháng 4 không có ngày 31'],
    [{ cal: 'solar', y: 1945, m: 13 }, 'Too big'],
    [{ cal: 'solar', y: 1945, extra: 1 }, 'Unrecognized key'],
  ])('không hợp lệ: %o', (fd, message) => {
    const result = flexDateSchema.safeParse(fd);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message).join(' | ')).toContain(message);
  });
});

describe('quy đổi', () => {
  it('dương lịch đủ ngày → âm lịch', () => {
    expect(flexToLunar({ cal: 'solar', y: 2024, m: 2, d: 10 })).toEqual({ y: 2024, m: 1, d: 1, leap: false });
    expect(flexToSolar({ cal: 'solar', y: 2024, m: 2, d: 10 })).toEqual({ y: 2024, m: 2, d: 10 });
  });

  it('âm lịch đủ ngày → dương lịch, kể cả tháng nhuận', () => {
    expect(flexToSolar({ cal: 'lunar', y: 2023, m: 2, d: 1, leap: true })).toEqual({ y: 2023, m: 3, d: 22 });
    expect(flexToLunar({ cal: 'lunar', y: 2023, m: 2, d: 1, leap: true })).toEqual({
      y: 2023,
      m: 2,
      d: 1,
      leap: true,
    });
  });

  it('thiếu thông tin hoặc ngày không tồn tại → null', () => {
    expect(flexToSolar({ cal: 'lunar', m: 3, d: 12 })).toBeNull();
    expect(flexToSolar({ cal: 'solar', y: 1945 })).toBeNull();
    expect(flexToSolar({ cal: 'lunar', y: 2024, m: 4, d: 1, leap: true })).toBeNull();
    expect(flexToLunar({ cal: 'lunar', y: 2024, m: 4, d: 1, leap: true })).toBeNull();
  });

  it('năm dương lịch gần đúng', () => {
    // 25/12 âm lịch năm Giáp Thìn rơi vào tháng 1/2025
    expect(approxSolarYear({ cal: 'lunar', y: 2024, m: 12, d: 25 })).toBe(2025);
    expect(approxSolarYear({ cal: 'lunar', y: 1850, qual: 'about' })).toBe(1850);
    expect(approxSolarYear({ cal: 'lunar', m: 3, d: 12 })).toBeNull();
    expect(approxSolarYear(null)).toBeNull();
  });

  it('khóa sắp xếp theo thời gian', () => {
    const dates: FlexDate[] = [
      { cal: 'solar', y: 1950 },
      { cal: 'lunar', y: 1949, m: 12, d: 30 },
      { cal: 'solar', y: 1949, m: 6, d: 1 },
    ];
    const sorted = [...dates].sort((a, b) => flexSortKey(a)! - flexSortKey(b)!);
    expect(sorted).toEqual([dates[2], dates[0], dates[1]]);
    expect(flexSortKey({ cal: 'lunar', m: 3, d: 12 })).toBeNull();
  });
});

describe('hiển thị', () => {
  it.each<[FlexDate, string]>([
    [{ cal: 'solar', y: 1945, m: 8, d: 15 }, '15/8/1945'],
    [{ cal: 'solar', y: 1945, m: 8 }, 'tháng 8/1945'],
    [{ cal: 'solar', y: 1945 }, 'năm 1945'],
    [{ cal: 'solar', y: 1850, qual: 'about' }, 'khoảng năm 1850'],
    [{ cal: 'solar', y: 1900, qual: 'before' }, 'trước năm 1900'],
    [{ cal: 'solar', m: 2, d: 3 }, '3/2'],
    [{ cal: 'lunar', y: 1945, m: 3, d: 12 }, 'ngày 12 tháng 3 âm lịch năm Ất Dậu (1945)'],
    [{ cal: 'lunar', m: 3, d: 12 }, 'ngày 12 tháng 3 âm lịch'],
    [{ cal: 'lunar', y: 2023, m: 2, d: 1, leap: true }, 'ngày 1 tháng 2 nhuận âm lịch năm Quý Mão (2023)'],
    [{ cal: 'lunar', y: 1850, qual: 'after' }, 'sau năm Canh Tuất (1850)'],
  ])('%o → %s', (fd, text) => {
    expect(formatFlexDate(fd)).toBe(text);
  });

  it('kèm ngày quy đổi', () => {
    expect(formatFlexDateWithEquivalent({ cal: 'solar', y: 2024, m: 2, d: 10 })).toBe(
      '10/2/2024 (ngày 1 tháng 1 âm lịch năm Giáp Thìn)',
    );
    expect(formatFlexDateWithEquivalent({ cal: 'lunar', y: 2024, m: 1, d: 1 })).toBe(
      'ngày 1 tháng 1 âm lịch năm Giáp Thìn (2024) (10/2/2024 dương lịch)',
    );
    expect(formatFlexDateWithEquivalent({ cal: 'lunar', m: 1, d: 1 })).toBe('ngày 1 tháng 1 âm lịch');
  });
});

describe('flexDateWarning', () => {
  it('ngày 30 của tháng thiếu', () => {
    // Tháng 7 năm Ất Dậu 1945 chỉ có 29 ngày
    expect(flexDateWarning({ cal: 'lunar', y: 1945, m: 7, d: 30 })).toBe(
      'Theo lịch, tháng 7 âm lịch năm Ất Dậu (1945) chỉ có 29 ngày',
    );
    expect(flexDateWarning({ cal: 'lunar', y: 1945, m: 7, d: 29 })).toBeNull();
  });

  it('tháng nhuận không có trong năm', () => {
    // 2023 nhuận tháng 2
    expect(flexDateWarning({ cal: 'lunar', y: 2023, m: 2, d: 1, leap: true })).toBeNull();
    expect(flexDateWarning({ cal: 'lunar', y: 2023, m: 3, leap: true })).toBe(
      'Theo lịch, năm Quý Mão (2023) không có tháng 3 nhuận',
    );
  });

  it('không cảnh báo khi thiếu năm, dương lịch hoặc ngoài khoảng hỗ trợ', () => {
    expect(flexDateWarning({ cal: 'lunar', m: 7, d: 30 })).toBeNull();
    expect(flexDateWarning({ cal: 'solar', y: 1945, m: 7, d: 30 })).toBeNull();
    expect(flexDateWarning({ cal: 'lunar', y: 1700, m: 7, d: 30 })).toBeNull();
  });
});
