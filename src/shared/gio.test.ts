import { describe, expect, it } from 'vitest';
import type { FlexDate } from './flexdate';
import {
  gioAnchorOf,
  gioDateInLunarYear,
  gioOccurrencesBetween,
  nextGio,
  upcomingGios,
  type GioAnchor,
} from './gio';
import {
  addDays,
  formatIsoDate,
  leapMonthOf,
  lunarMonthDays,
  lunarToSolar,
  solarToJd,
  solarToLunar,
  jdToSolar,
} from './lunar';

const iso = (d: { y: number; m: number; d: number } | null | undefined) => (d ? formatIsoDate(d) : null);

describe('gioAnchorOf: lấy ngày âm của ngày mất', () => {
  it('ngày mất ghi âm lịch, không rõ năm', () => {
    expect(gioAnchorOf({ cal: 'lunar', m: 3, d: 12 })).toEqual({ m: 3, d: 12, leap: false, deathYear: undefined });
  });

  it('ngày mất ghi âm lịch tháng nhuận', () => {
    expect(gioAnchorOf({ cal: 'lunar', y: 2023, m: 2, d: 5, leap: true })).toEqual({
      m: 2,
      d: 5,
      leap: true,
      deathYear: 2023,
    });
  });

  it('ngày mất ghi dương lịch đủ ngày được đổi sang âm', () => {
    // 10/2/2024 là mùng 1 Tết Giáp Thìn
    expect(gioAnchorOf({ cal: 'solar', y: 2024, m: 2, d: 10 })).toEqual({ m: 1, d: 1, leap: false, deathYear: 2024 });
  });

  it('ngày mất trước 1968 được đổi theo lịch cũ (múi giờ 8)', () => {
    // Tìm một ngày năm 1950–1967 mà hai cách tính cho kết quả khác nhau
    let found = false;
    for (let jd = solarToJd({ y: 1950, m: 1, d: 1 }); jd < solarToJd({ y: 1968, m: 1, d: 1 }); jd++) {
      const day = jdToSolar(jd);
      const old = solarToLunar(day, { timeZone: 8 })!;
      const modern = solarToLunar(day, { timeZone: 7 })!;
      if (old.d === modern.d && old.m === modern.m) continue;
      expect(gioAnchorOf({ cal: 'solar', ...day })).toEqual({ m: old.m, d: old.d, leap: old.leap, deathYear: old.y });
      found = true;
      break;
    }
    expect(found).toBe(true);
  });

  it('thiếu thông tin → null', () => {
    expect(gioAnchorOf(null)).toBeNull();
    expect(gioAnchorOf({ cal: 'lunar', y: 1945 })).toBeNull();
    expect(gioAnchorOf({ cal: 'lunar', y: 1945, m: 3 })).toBeNull();
    expect(gioAnchorOf({ cal: 'solar', m: 3, d: 12 })).toBeNull();
  });
});

describe('gioDateInLunarYear', () => {
  it('ngày thường', () => {
    // 10/3 âm năm 2025 là 7/4/2025, nên 12/3 là 9/4/2025
    expect(iso(gioDateInLunarYear({ m: 3, d: 12, leap: false }, 2025))).toBe('2025-04-09');
  });

  it('mất tháng nhuận: mặc định làm giỗ tháng thường cùng số', () => {
    const anchor: GioAnchor = { m: 2, d: 5, leap: true };
    expect(iso(gioDateInLunarYear(anchor, 2024))).toBe(iso(lunarToSolar({ y: 2024, m: 2, d: 5, leap: false })));
  });

  it('mất tháng nhuận, quy tắc "leap-if-exists": năm có tháng nhuận đó thì làm tháng nhuận', () => {
    const anchor: GioAnchor = { m: 2, d: 5, leap: true };
    let year = 2024;
    while (leapMonthOf(year) !== 2) year++;
    const regular = lunarToSolar({ y: year, m: 2, d: 5, leap: false });
    const leap = lunarToSolar({ y: year, m: 2, d: 5, leap: true });
    expect(iso(gioDateInLunarYear(anchor, year))).toBe(iso(regular));
    expect(iso(gioDateInLunarYear(anchor, year, { leapMonth: 'leap-if-exists', missingDay30: 'last-day' }))).toBe(
      iso(leap),
    );
    // Năm không có tháng 2 nhuận vẫn làm tháng thường
    expect(iso(gioDateInLunarYear(anchor, 2024, { leapMonth: 'leap-if-exists', missingDay30: 'last-day' }))).toBe(
      iso(lunarToSolar({ y: 2024, m: 2, d: 5, leap: false })),
    );
  });

  it('mất ngày 30, năm đó tháng chỉ có 29 ngày', () => {
    // Tìm một năm mà tháng 6 chỉ có 29 ngày
    let year = 2024;
    while (lunarMonthDays(year, 6, false) !== 29) year++;
    const day29 = lunarToSolar({ y: year, m: 6, d: 29, leap: false })!;
    const anchor: GioAnchor = { m: 6, d: 30, leap: false };
    expect(iso(gioDateInLunarYear(anchor, year))).toBe(iso(day29));
    expect(iso(gioDateInLunarYear(anchor, year, { leapMonth: 'regular', missingDay30: 'next-day' }))).toBe(
      iso(addDays(day29, 1)),
    );
  });

  it('mất ngày 30, năm đó tháng đủ 30 ngày thì làm đúng ngày 30', () => {
    let year = 2024;
    while (lunarMonthDays(year, 6, false) !== 30) year++;
    expect(iso(gioDateInLunarYear({ m: 6, d: 30, leap: false }, year))).toBe(
      iso(lunarToSolar({ y: year, m: 6, d: 30, leap: false })),
    );
  });
});

describe('các lần giỗ', () => {
  const anchor: GioAnchor = { m: 3, d: 12, leap: false, deathYear: 2020 };

  it('liệt kê trong khoảng, có tiên thường và số năm', () => {
    const list = gioOccurrencesBetween(anchor, { y: 2024, m: 1, d: 1 }, { y: 2026, m: 12, d: 31 });
    expect(list.map((o) => o.lunarYear)).toEqual([2024, 2025, 2026]);
    expect(list.map((o) => o.yearsSinceDeath)).toEqual([4, 5, 6]);
    const in2025 = list[1]!;
    expect(iso(in2025.date)).toBe('2025-04-09');
    expect(iso(in2025.tienThuong)).toBe('2025-04-08');
  });

  it('không tính năm mất và các năm trước đó; giỗ đầu là năm thứ 1', () => {
    const list = gioOccurrencesBetween(anchor, { y: 2018, m: 1, d: 1 }, { y: 2021, m: 12, d: 31 });
    expect(list.map((o) => o.lunarYear)).toEqual([2021]);
    expect(list[0]!.yearsSinceDeath).toBe(1);
  });

  it('nextGio: đúng ngày giỗ thì trả về hôm nay, qua rồi thì sang năm', () => {
    expect(iso(nextGio(anchor, { y: 2025, m: 4, d: 9 })?.date)).toBe('2025-04-09');
    expect(nextGio(anchor, { y: 2025, m: 4, d: 10 })?.lunarYear).toBe(2026);
  });

  it('nextGio khi không rõ năm mất', () => {
    expect(iso(nextGio({ m: 3, d: 12, leap: false }, { y: 2025, m: 1, d: 1 })?.date)).toBe('2025-04-09');
  });
});

describe('upcomingGios', () => {
  type P = { id: string; death: FlexDate | null };
  const persons: P[] = [
    { id: 'a', death: { cal: 'lunar', m: 3, d: 12 } }, // 9/4/2025
    { id: 'b', death: { cal: 'lunar', m: 3, d: 1 } }, // 29/3/2025
    { id: 'c', death: null },
    { id: 'd', death: { cal: 'lunar', y: 1990 } },
    { id: 'e', death: { cal: 'lunar', m: 8, d: 15 } }, // 6/10/2025
  ];

  it('sắp theo ngày, bỏ qua người thiếu ngày mất', () => {
    const list = upcomingGios(persons, { y: 2025, m: 3, d: 20 }, 30);
    expect(list.map((g) => [g.person.id, iso(g.date), g.daysUntil])).toEqual([
      ['b', '2025-03-29', 9],
      ['a', '2025-04-09', 20],
    ]);
  });

  it('khoảng N ngày tính cả hôm nay', () => {
    expect(upcomingGios(persons, { y: 2025, m: 3, d: 29 }, 1).map((g) => g.person.id)).toEqual(['b']);
    expect(upcomingGios(persons, { y: 2025, m: 3, d: 28 }, 1)).toEqual([]);
    expect(upcomingGios(persons, { y: 2025, m: 3, d: 28 }, 0)).toEqual([]);
  });

  it('dùng mốc đổi múi giờ âm lịch trong cài đặt khi đổi ngày mất dương lịch', () => {
    // Mất 29/1/1968: miền Bắc (mốc 1968) là mùng 1 Tết Mậu Thân, miền Nam (mốc 1976) là 30 Tết Đinh Mùi.
    const p = [{ id: 'x', death: { cal: 'solar', y: 1968, m: 1, d: 29 } satisfies FlexDate }];
    const from = { y: 2026, m: 2, d: 10 };
    expect(upcomingGios(p, from, 15).map((g) => iso(g.date))).toEqual(['2026-02-17']);
    expect(upcomingGios(p, from, 15, undefined, { cutoverYear: 1976 }).map((g) => iso(g.date))).toEqual(['2026-02-16']);
  });
});
