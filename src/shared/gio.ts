import type { FlexDate } from './flexdate';
import {
  addDays,
  compareSolar,
  leapMonthOf,
  lunarMonthDays,
  lunarToSolar,
  solarToJd,
  solarToLunar,
  type CalendarOptions,
  type SolarDate,
} from './lunar';

/**
 * Quy tắc tính ngày giỗ. Mặc định theo cách phổ biến; dòng họ có thể đổi
 * trong phần cài đặt.
 */
export interface GioRules {
  /**
   * Người mất vào tháng nhuận:
   * - 'regular': làm giỗ vào tháng thường cùng số (mặc định).
   * - 'leap-if-exists': năm nào có đúng tháng nhuận đó thì làm vào tháng nhuận,
   *   còn lại làm vào tháng thường.
   */
  leapMonth: 'regular' | 'leap-if-exists';
  /**
   * Người mất ngày 30 mà năm đó tháng chỉ có 29 ngày:
   * - 'last-day': làm giỗ ngày 29, tức ngày cuối tháng (mặc định).
   * - 'next-day': làm giỗ ngày hôm sau, tức mùng 1 tháng kế tiếp.
   */
  missingDay30: 'last-day' | 'next-day';
}

export const DEFAULT_GIO_RULES: GioRules = { leapMonth: 'regular', missingDay30: 'last-day' };

/** Ngày/tháng âm lịch của ngày mất, dùng để tính giỗ hằng năm. */
export interface GioAnchor {
  m: number;
  d: number;
  leap: boolean;
  /** Năm âm lịch mất, nếu biết. */
  deathYear?: number;
}

/** Một lần giỗ cụ thể. */
export interface GioOccurrence {
  /** Ngày giỗ (dương lịch). */
  date: SolarDate;
  /** Ngày tiên thường: hôm trước ngày giỗ. */
  tienThuong: SolarDate;
  /** Năm âm lịch của lần giỗ này. */
  lunarYear: number;
  /** Năm thứ mấy kể từ khi mất (1 = giỗ đầu), nếu biết năm mất. */
  yearsSinceDeath?: number;
}

/**
 * Lấy ngày/tháng âm lịch để làm giỗ từ ngày mất. Ngày mất ghi âm lịch cần có
 * ngày và tháng; ngày mất ghi dương lịch cần đủ ngày/tháng/năm để quy đổi.
 * Trả null nếu chưa đủ thông tin.
 */
export function gioAnchorOf(death: FlexDate | null | undefined, opts?: CalendarOptions): GioAnchor | null {
  if (!death || death.m === undefined || death.d === undefined) return null;
  if (death.cal === 'lunar') {
    return { m: death.m, d: death.d, leap: death.leap ?? false, deathYear: death.y };
  }
  if (death.y === undefined) return null;
  const lunar = solarToLunar({ y: death.y, m: death.m, d: death.d }, opts);
  if (!lunar) return null;
  return { m: lunar.m, d: lunar.d, leap: lunar.leap, deathYear: lunar.y };
}

/** Ngày giỗ (dương lịch) trong một năm âm lịch, theo quy tắc. */
export function gioDateInLunarYear(
  anchor: GioAnchor,
  lunarYear: number,
  rules: GioRules = DEFAULT_GIO_RULES,
  opts?: CalendarOptions,
): SolarDate | null {
  const useLeap =
    anchor.leap && rules.leapMonth === 'leap-if-exists' && leapMonthOf(lunarYear, opts) === anchor.m;
  const days = lunarMonthDays(lunarYear, anchor.m, useLeap, opts);
  if (days === null) return null;
  if (anchor.d <= days) {
    return lunarToSolar({ y: lunarYear, m: anchor.m, d: anchor.d, leap: useLeap }, opts);
  }
  // Ngày 30 nhưng tháng năm nay chỉ có 29 ngày.
  const lastDay = lunarToSolar({ y: lunarYear, m: anchor.m, d: days, leap: useLeap }, opts);
  if (!lastDay) return null;
  return rules.missingDay30 === 'next-day' ? addDays(lastDay, 1) : lastDay;
}

function occurrence(anchor: GioAnchor, lunarYear: number, date: SolarDate): GioOccurrence {
  const result: GioOccurrence = { date, tienThuong: addDays(date, -1), lunarYear };
  if (anchor.deathYear !== undefined) result.yearsSinceDeath = lunarYear - anchor.deathYear;
  return result;
}

/**
 * Các lần giỗ nằm trong khoảng [from, to] (tính cả hai đầu), theo thứ tự thời gian.
 * Không tính các năm trước hoặc đúng năm mất.
 */
export function gioOccurrencesBetween(
  anchor: GioAnchor,
  from: SolarDate,
  to: SolarDate,
  rules: GioRules = DEFAULT_GIO_RULES,
  opts?: CalendarOptions,
): GioOccurrence[] {
  const firstYear = (solarToLunar(from, opts)?.y ?? from.y) - 1;
  const lastYear = (solarToLunar(to, opts)?.y ?? to.y) + 1;
  const result: GioOccurrence[] = [];
  for (let ly = firstYear; ly <= lastYear; ly++) {
    if (anchor.deathYear !== undefined && ly <= anchor.deathYear) continue;
    const date = gioDateInLunarYear(anchor, ly, rules, opts);
    if (date && compareSolar(date, from) >= 0 && compareSolar(date, to) <= 0) {
      result.push(occurrence(anchor, ly, date));
    }
  }
  return result;
}

/** Lần giỗ gần nhất kể từ ngày `from` (tính cả hôm nay). */
export function nextGio(
  anchor: GioAnchor,
  from: SolarDate,
  rules: GioRules = DEFAULT_GIO_RULES,
  opts?: CalendarOptions,
): GioOccurrence | null {
  // Một năm âm lịch dài tối đa 385 ngày nên khoảng 400 ngày luôn chứa ít nhất một lần giỗ.
  return gioOccurrencesBetween(anchor, from, addDays(from, 400), rules, opts)[0] ?? null;
}

export interface UpcomingGio<P> extends GioOccurrence {
  person: P;
  /** Số ngày từ hôm nay đến ngày giỗ (0 = hôm nay). */
  daysUntil: number;
}

/**
 * Danh sách giỗ trong `days` ngày tới (tính cả hôm nay), sắp theo ngày.
 * Người chưa đủ thông tin ngày mất bị bỏ qua. `opts` (mốc đổi múi giờ âm lịch
 * trong cài đặt) cần cho người mất trước mốc mà ngày mất ghi dương lịch.
 */
export function upcomingGios<P extends { death?: FlexDate | null }>(
  persons: readonly P[],
  today: SolarDate,
  days: number,
  rules: GioRules = DEFAULT_GIO_RULES,
  opts?: CalendarOptions,
): UpcomingGio<P>[] {
  if (days < 1) return [];
  const end = addDays(today, days - 1);
  const todayJd = solarToJd(today);
  const result: UpcomingGio<P>[] = [];
  for (const person of persons) {
    const anchor = gioAnchorOf(person.death, opts);
    if (!anchor) continue;
    for (const occ of gioOccurrencesBetween(anchor, today, end, rules, opts)) {
      result.push({ ...occ, person, daysUntil: solarToJd(occ.date) - todayJd });
    }
  }
  return result.sort((a, b) => a.daysUntil - b.daysUntil);
}
