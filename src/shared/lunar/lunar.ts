import { leapMonthOffset, lunarMonth11, newMoonDay } from './astro';
import { isValidSolarDate, jdToSolar, solarToJd, type SolarDate } from './solar';

/** Ngày âm lịch. `leap` = tháng nhuận. */
export interface LunarDate {
  y: number;
  m: number;
  d: number;
  leap: boolean;
}

/** Một tháng âm lịch: số tháng, có nhuận không, ngày Julius của mùng 1, số ngày (29 hoặc 30). */
export interface LunarMonthInfo {
  m: number;
  leap: boolean;
  startJd: number;
  days: number;
}

/**
 * Khoảng năm được hỗ trợ khi quy đổi. Trước 1800 lịch dùng ở Việt Nam khác
 * cách tính hiện đại nên kết quả quy đổi không đáng tin; sau 2199 thuật toán
 * gần đúng sai số tăng.
 */
export const MIN_YEAR = 1800;
export const MAX_YEAR = 2199;

/**
 * Năm bắt đầu dùng âm lịch tính theo múi giờ 7. Quyết định ngày 8/8/1967 của
 * Chính phủ VNDCCH áp dụng từ 1968 (vì vậy Tết Mậu Thân miền Bắc là 29/1/1968,
 * miền Nam là 30/1/1968). Trước đó âm lịch ở Việt Nam theo lịch Trung Quốc,
 * ở đây tính gần đúng bằng múi giờ 8. Miền Nam dùng lịch cũ đến 1975, nên
 * dòng họ ở miền Nam có thể đặt mốc là 1976.
 */
export const DEFAULT_CUTOVER_YEAR = 1968;

export interface CalendarOptions {
  /** Ép dùng một múi giờ cụ thể (7 hoặc 8), bỏ qua mốc lịch sử. */
  timeZone?: number;
  /** Năm bắt đầu dùng múi giờ 7. Mặc định 1968. */
  cutoverYear?: number;
}

/** Múi giờ dùng để tính âm lịch Việt Nam cho một năm. */
export function vnTimeZone(year: number, cutoverYear = DEFAULT_CUTOVER_YEAR): number {
  return year < cutoverYear ? 8 : 7;
}

function resolveTimeZone(year: number, opts?: CalendarOptions): number {
  return opts?.timeZone ?? vnTimeZone(year, opts?.cutoverYear);
}

function inRange(year: number): boolean {
  return Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR;
}

const SYNODIC_MONTH = 29.530588853;
const K_EPOCH = 2415021.076998695;

/**
 * Các tháng âm lịch từ tháng 11 của năm âm `y` (chứa đông chí của năm dương `y`)
 * đến trước tháng 11 của năm sau. Có 12 hoặc 13 tháng.
 */
function monthsFromMonth11(y: number, timeZone: number): LunarMonthInfo[] {
  const a11 = lunarMonth11(y, timeZone);
  const b11 = lunarMonth11(y + 1, timeZone);
  const k = Math.floor(0.5 + (a11 - K_EPOCH) / SYNODIC_MONTH);
  const count = b11 - a11 > 365 ? 13 : 12;
  const leapOff = count === 13 ? leapMonthOffset(a11, timeZone) : -1;

  const months: LunarMonthInfo[] = [];
  for (let i = 0; i < count; i++) {
    const start = newMoonDay(k + i, timeZone);
    const end = i === count - 1 ? b11 : newMoonDay(k + i + 1, timeZone);
    const regularIndex = leapOff > 0 && i >= leapOff ? i - 1 : i;
    months.push({
      m: ((10 + regularIndex) % 12) + 1,
      leap: i === leapOff,
      startJd: start,
      days: end - start,
    });
  }
  return months;
}

const yearCache = new Map<string, LunarMonthInfo[]>();

/**
 * Các tháng của năm âm lịch `lunarYear` theo thứ tự (tháng Giêng đến tháng
 * Chạp, kể cả tháng nhuận), tính với múi giờ `timeZone`.
 */
export function lunarYearMonths(lunarYear: number, timeZone: number): LunarMonthInfo[] {
  const key = `${lunarYear}@${timeZone}`;
  let months = yearCache.get(key);
  if (!months) {
    // Tháng Giêng..tháng 10 nằm trong chu kỳ bắt đầu từ tháng 11 năm trước;
    // tháng 11, tháng Chạp (và tháng nhuận sau chúng) nằm trong chu kỳ của năm này.
    const early = monthsFromMonth11(lunarYear - 1, timeZone).filter((x) => x.m <= 10);
    const late = monthsFromMonth11(lunarYear, timeZone).filter((x) => x.m >= 11);
    months = [...early, ...late];
    yearCache.set(key, months);
  }
  return months;
}

/** Tháng nhuận của năm âm lịch, 0 nếu năm đó không nhuận. */
export function leapMonthOf(lunarYear: number, opts?: CalendarOptions): number {
  if (!inRange(lunarYear)) return 0;
  const tz = resolveTimeZone(lunarYear, opts);
  return lunarYearMonths(lunarYear, tz).find((x) => x.leap)?.m ?? 0;
}

/** Số ngày (29 hoặc 30) của một tháng âm lịch; null nếu tháng đó không tồn tại. */
export function lunarMonthDays(
  lunarYear: number,
  month: number,
  leap: boolean,
  opts?: CalendarOptions,
): number | null {
  if (!inRange(lunarYear)) return null;
  const tz = resolveTimeZone(lunarYear, opts);
  const info = lunarYearMonths(lunarYear, tz).find((x) => x.m === month && x.leap === leap);
  return info?.days ?? null;
}

/**
 * Đổi ngày âm lịch sang dương lịch. Trả null nếu ngày không tồn tại (tháng
 * nhuận không có trong năm, ngày 30 của tháng thiếu…) hoặc năm ngoài khoảng hỗ trợ.
 */
export function lunarToSolar(date: LunarDate, opts?: CalendarOptions): SolarDate | null {
  if (!inRange(date.y)) return null;
  const tz = resolveTimeZone(date.y, opts);
  const info = lunarYearMonths(date.y, tz).find((x) => x.m === date.m && x.leap === date.leap);
  if (!info || !Number.isInteger(date.d) || date.d < 1 || date.d > info.days) return null;
  return jdToSolar(info.startJd + date.d - 1);
}

/** Đổi ngày dương lịch sang âm lịch. Trả null nếu ngày không hợp lệ hoặc ngoài khoảng hỗ trợ. */
export function solarToLunar(date: SolarDate, opts?: CalendarOptions): LunarDate | null {
  if (!isValidSolarDate(date) || !inRange(date.y)) return null;
  const tz = resolveTimeZone(date.y, opts);
  const jd = solarToJd(date);
  // Một ngày dương thuộc năm âm cùng số, hoặc năm âm trước đó (tháng 1–2 dương lịch).
  for (const ly of [date.y, date.y - 1]) {
    if (!inRange(ly)) continue;
    for (const info of lunarYearMonths(ly, tz)) {
      if (jd >= info.startJd && jd < info.startJd + info.days) {
        return { y: ly, m: info.m, d: jd - info.startJd + 1, leap: info.leap };
      }
    }
  }
  return null;
}

/** Ngày mùng 1 Tết (dương lịch) của năm âm lịch. */
export function tetOf(lunarYear: number, opts?: CalendarOptions): SolarDate | null {
  return lunarToSolar({ y: lunarYear, m: 1, d: 1, leap: false }, opts);
}

