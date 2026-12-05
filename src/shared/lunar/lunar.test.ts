import { describe, expect, it } from 'vitest';
import { HND_TZ7, HND_TZ8 } from './hnd-fixture';
import {
  canChiOfYear,
  formatIsoDate,
  leapMonthOf,
  lunarMonthDays,
  lunarToSolar,
  MAX_YEAR,
  MIN_YEAR,
  solarToJd,
  solarToLunar,
  tetOf,
  vnTimeZone,
  jdToSolar,
} from './index';

const iso = (d: { y: number; m: number; d: number } | null) => (d ? formatIsoDate(d) : null);

describe('đối chiếu với lịch của Hồ Ngọc Đức', () => {
  it.each(HND_TZ7)('múi giờ 7, năm %i: Tết %s, nhuận tháng %i', (year, tet, leap) => {
    expect(iso(tetOf(year, { timeZone: 7 }))).toBe(tet);
    expect(leapMonthOf(year, { timeZone: 7 })).toBe(leap);
  });

  it.each(HND_TZ8)('múi giờ 8, năm %i: Tết %s, nhuận tháng %i', (year, tet, leap) => {
    expect(iso(tetOf(year, { timeZone: 8 }))).toBe(tet);
    expect(leapMonthOf(year, { timeZone: 8 })).toBe(leap);
  });
});

describe('các ngày đã biết (lịch Việt Nam hiện hành)', () => {
  it.each([
    // [âm lịch d/m/y, dương lịch]
    [{ y: 2024, m: 1, d: 1 }, '2024-02-10'], // Tết Giáp Thìn
    [{ y: 2025, m: 1, d: 1 }, '2025-01-29'], // Tết Ất Tỵ
    [{ y: 2026, m: 1, d: 1 }, '2026-02-17'], // Tết Bính Ngọ
    [{ y: 2023, m: 3, d: 10 }, '2023-04-29'], // Giỗ Tổ Hùng Vương
    [{ y: 2024, m: 3, d: 10 }, '2024-04-18'],
    [{ y: 2025, m: 3, d: 10 }, '2025-04-07'],
    [{ y: 2024, m: 8, d: 15 }, '2024-09-17'], // Trung thu
    [{ y: 2025, m: 8, d: 15 }, '2025-10-06'],
    [{ y: 2024, m: 7, d: 15 }, '2024-08-18'], // Vu Lan
  ])('%o → %s', (lunar, solar) => {
    expect(iso(lunarToSolar({ ...lunar, leap: false }))).toBe(solar);
  });

  it('những năm lịch Việt Nam khác lịch Trung Quốc', () => {
    expect(iso(tetOf(1985))).toBe('1985-01-21');
    expect(iso(tetOf(1985, { timeZone: 8 }))).toBe('1985-02-20');
    expect(iso(tetOf(2007))).toBe('2007-02-17');
    expect(iso(tetOf(2007, { timeZone: 8 }))).toBe('2007-02-18');
  });

  it('tháng nhuận', () => {
    expect(leapMonthOf(2020)).toBe(4);
    expect(leapMonthOf(2023)).toBe(2);
    expect(leapMonthOf(2024)).toBe(0);
    expect(leapMonthOf(2025)).toBe(6);
    expect(leapMonthOf(2033)).toBe(11);
  });

  it('ngày trong tháng nhuận', () => {
    // Năm 2023 nhuận tháng 2: tháng 2 thường bắt đầu 20/2, tháng 2 nhuận bắt đầu 22/3
    expect(iso(lunarToSolar({ y: 2023, m: 2, d: 1, leap: false }))).toBe('2023-02-20');
    expect(iso(lunarToSolar({ y: 2023, m: 2, d: 1, leap: true }))).toBe('2023-03-22');
    expect(solarToLunar({ y: 2023, m: 3, d: 22 })).toEqual({ y: 2023, m: 2, d: 1, leap: true });
  });
});

describe('mốc lịch sử 1968', () => {
  it('chọn múi giờ theo năm', () => {
    expect(vnTimeZone(1967)).toBe(8);
    expect(vnTimeZone(1968)).toBe(7);
    expect(vnTimeZone(1975, 1976)).toBe(8);
  });

  it('Tết Mậu Thân: miền Bắc 29/1/1968, miền Nam 30/1/1968', () => {
    expect(iso(tetOf(1968))).toBe('1968-01-29');
    expect(iso(tetOf(1968, { cutoverYear: 1976 }))).toBe('1968-01-30');
  });

  it('ngày trước 1968 mặc định tính theo múi giờ 8', () => {
    for (const [year, tet] of HND_TZ8) {
      expect(iso(tetOf(year))).toBe(tet);
    }
  });
});

describe('quy đổi hai chiều', () => {
  it('dương → âm → dương khớp với mọi ngày 1900–2100', () => {
    const start = solarToJd({ y: 1900, m: 1, d: 31 });
    const end = solarToJd({ y: 2100, m: 12, d: 31 });
    for (let jd = start; jd <= end; jd++) {
      const solar = jdToSolar(jd);
      const lunar = solarToLunar(solar);
      if (!lunar) throw new Error(`Không đổi được ${formatIsoDate(solar)}`);
      const back = lunarToSolar(lunar);
      if (!back || solarToJd(back) !== jd) {
        throw new Error(`${formatIsoDate(solar)} → ${JSON.stringify(lunar)} → ${iso(back)}`);
      }
    }
  });

  it('mỗi năm âm có 12 tháng (353–355 ngày) hoặc 13 tháng (383–385 ngày)', () => {
    for (let y = MIN_YEAR + 1; y < MAX_YEAR; y++) {
      const leap = leapMonthOf(y);
      let total = 0;
      for (let m = 1; m <= 12; m++) {
        total += lunarMonthDays(y, m, false) ?? Number.NaN;
        if (m === leap) total += lunarMonthDays(y, m, true) ?? Number.NaN;
      }
      const ok = leap ? total >= 383 && total <= 385 : total >= 353 && total <= 355;
      expect(ok, `năm ${y}: ${total} ngày, nhuận ${leap}`).toBe(true);
    }
  });
});

describe('ngày không hợp lệ', () => {
  it('tháng nhuận không tồn tại', () => {
    expect(lunarToSolar({ y: 2024, m: 4, d: 1, leap: true })).toBeNull();
    expect(lunarMonthDays(2024, 4, true)).toBeNull();
  });

  it('ngày 30 của tháng thiếu', () => {
    const days = lunarMonthDays(2024, 1, false);
    expect(days === 29 || days === 30).toBe(true);
    const thirtieth = lunarToSolar({ y: 2024, m: 1, d: 30, leap: false });
    expect(thirtieth === null).toBe(days === 29);
  });

  it('ngày dương không hợp lệ hoặc ngoài khoảng hỗ trợ', () => {
    expect(solarToLunar({ y: 2023, m: 2, d: 29 })).toBeNull();
    expect(solarToLunar({ y: 1700, m: 5, d: 1 })).toBeNull();
    expect(lunarToSolar({ y: 2300, m: 1, d: 1, leap: false })).toBeNull();
    expect(lunarToSolar({ y: 2024, m: 1, d: 0, leap: false })).toBeNull();
  });
});

describe('Can Chi', () => {
  it.each([
    [1900, 'Canh Tý'],
    [1945, 'Ất Dậu'],
    [1968, 'Mậu Thân'],
    [1984, 'Giáp Tý'],
    [2024, 'Giáp Thìn'],
    [2025, 'Ất Tỵ'],
    [2026, 'Bính Ngọ'],
  ])('%i → %s', (year, name) => {
    expect(canChiOfYear(year)).toBe(name);
  });
});
