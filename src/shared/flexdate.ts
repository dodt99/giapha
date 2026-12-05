import { z } from 'zod';
import {
  canChiOfYear,
  daysInSolarMonth,
  isValidSolarDate,
  leapMonthOf,
  lunarMonthDays,
  lunarToSolar,
  MAX_YEAR,
  MIN_YEAR,
  solarToJd,
  solarToLunar,
  type CalendarOptions,
  type LunarDate,
  type SolarDate,
} from './lunar';

/**
 * Ngày tháng "linh hoạt" như gia phả hay ghi: âm hoặc dương lịch, thiếu
 * ngày/tháng/năm, hoặc chỉ ước chừng.
 *
 * Ví dụ:
 * - "mất 12/3 âm lịch, không rõ năm": `{ cal: 'lunar', m: 3, d: 12 }`
 * - "sinh khoảng 1850":               `{ cal: 'solar', y: 1850, qual: 'about' }`
 */
export const flexDateSchema = z
  .strictObject({
    cal: z.enum(['solar', 'lunar']),
    y: z.number().int().min(1).max(9999).optional(),
    m: z.number().int().min(1).max(12).optional(),
    d: z.number().int().min(1).max(31).optional(),
    /** Tháng nhuận (chỉ với âm lịch). */
    leap: z.boolean().optional(),
    /** Độ chắc chắn: chính xác (mặc định), khoảng, trước, sau. */
    qual: z.enum(['exact', 'about', 'before', 'after']).optional(),
  })
  .superRefine((v, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (v.y === undefined && v.m === undefined && v.d === undefined) {
      issue('Cần có ít nhất năm, hoặc ngày và tháng');
    }
    if (v.d !== undefined && v.m === undefined) issue('Có ngày thì phải có tháng');
    if (v.leap && v.cal !== 'lunar') issue('Tháng nhuận chỉ có ở âm lịch');
    if (v.leap && v.m === undefined) issue('Tháng nhuận phải ghi rõ tháng');
    if (v.d !== undefined && v.m !== undefined) {
      const max =
        v.cal === 'lunar' ? 30 : v.y !== undefined ? daysInSolarMonth(v.y, v.m) : daysInSolarMonth(2000, v.m);
      if (v.d > max) issue(`Tháng ${v.m} không có ngày ${v.d}`);
    }
  });

export type FlexDate = z.infer<typeof flexDateSchema>;

export function isCompleteDate(fd: FlexDate): fd is FlexDate & { y: number; m: number; d: number } {
  return fd.y !== undefined && fd.m !== undefined && fd.d !== undefined;
}

/** Ngày dương lịch tương ứng, nếu ngày đủ ngày/tháng/năm và quy đổi được. */
export function flexToSolar(fd: FlexDate, opts?: CalendarOptions): SolarDate | null {
  if (!isCompleteDate(fd)) return null;
  if (fd.cal === 'solar') {
    const date = { y: fd.y, m: fd.m, d: fd.d };
    return isValidSolarDate(date) ? date : null;
  }
  return lunarToSolar({ y: fd.y, m: fd.m, d: fd.d, leap: fd.leap ?? false }, opts);
}

/** Ngày âm lịch tương ứng, nếu ngày đủ ngày/tháng/năm và quy đổi được. */
export function flexToLunar(fd: FlexDate, opts?: CalendarOptions): LunarDate | null {
  if (!isCompleteDate(fd)) return null;
  if (fd.cal === 'lunar') {
    const date = { y: fd.y, m: fd.m, d: fd.d, leap: fd.leap ?? false };
    // Chỉ trả về nếu ngày này tồn tại trong lịch.
    return lunarToSolar(date, opts) ? date : null;
  }
  return solarToLunar({ y: fd.y, m: fd.m, d: fd.d }, opts);
}

/**
 * Năm dương lịch (gần đúng) để hiển thị gọn, ví dụ trên ô phả đồ "1890 – 1945".
 * Ngày âm đủ ngày/tháng/năm được quy đổi chính xác; các trường hợp khác lấy
 * nguyên số năm đã ghi.
 */
export function approxSolarYear(fd: FlexDate | null | undefined, opts?: CalendarOptions): number | null {
  if (!fd) return null;
  return flexToSolar(fd, opts)?.y ?? fd.y ?? null;
}

/**
 * Khóa để sắp xếp theo thời gian (số ngày Julius, gần đúng khi ngày thiếu).
 * Trả null nếu không có năm.
 */
export function flexSortKey(fd: FlexDate | null | undefined, opts?: CalendarOptions): number | null {
  if (!fd) return null;
  const solar = flexToSolar(fd, opts);
  if (solar) return solarToJd(solar);
  if (fd.y === undefined) return null;
  return solarToJd({ y: fd.y, m: fd.m ?? 1, d: Math.min(fd.d ?? 1, 28) });
}

const QUAL_PREFIX: Record<NonNullable<FlexDate['qual']>, string> = {
  exact: '',
  about: 'khoảng ',
  before: 'trước ',
  after: 'sau ',
};

function formatSolarParts(y?: number, m?: number, d?: number): string {
  if (d !== undefined && m !== undefined) return y !== undefined ? `${d}/${m}/${y}` : `${d}/${m}`;
  if (m !== undefined) return y !== undefined ? `tháng ${m}/${y}` : `tháng ${m}`;
  return y !== undefined ? `năm ${y}` : '';
}

function formatLunarParts(y?: number, m?: number, d?: number, leap?: boolean, numericYear = true): string {
  const parts: string[] = [];
  if (d !== undefined) parts.push(`ngày ${d}`);
  if (m !== undefined) parts.push(`tháng ${m}${leap ? ' nhuận' : ''}`, 'âm lịch');
  if (y !== undefined) parts.push(`năm ${canChiOfYear(y)}` + (numericYear ? ` (${y})` : ''));
  return parts.join(' ');
}

/**
 * Hiển thị ngày bằng tiếng Việt.
 * - Dương lịch: "15/8/1945", "tháng 8/1945", "năm 1945", "khoảng năm 1850"
 * - Âm lịch: "ngày 12 tháng 3 âm lịch năm Ất Dậu (1945)", "ngày 1 tháng 2 nhuận âm lịch"
 */
export function formatFlexDate(fd: FlexDate): string {
  const core =
    fd.cal === 'solar' ? formatSolarParts(fd.y, fd.m, fd.d) : formatLunarParts(fd.y, fd.m, fd.d, fd.leap);
  return QUAL_PREFIX[fd.qual ?? 'exact'] + core;
}

/**
 * Như formatFlexDate, kèm ngày quy đổi sang lịch còn lại khi ngày đủ ngày/tháng/năm.
 * Ví dụ: "15/8/1945 (ngày 8 tháng 7 âm lịch năm Ất Dậu)".
 */
export function formatFlexDateWithEquivalent(fd: FlexDate, opts?: CalendarOptions): string {
  const main = formatFlexDate(fd);
  if (fd.cal === 'solar') {
    const lunar = flexToLunar(fd, opts);
    return lunar ? `${main} (${formatLunarParts(lunar.y, lunar.m, lunar.d, lunar.leap, false)})` : main;
  }
  const solar = flexToSolar(fd, opts);
  return solar ? `${main} (${formatSolarParts(solar.y, solar.m, solar.d)} dương lịch)` : main;
}

/**
 * Cảnh báo (không chặn lưu) khi ngày âm lịch không có trong lịch đã tính: năm
 * không có tháng nhuận đó, hoặc tháng thiếu chỉ có 29 ngày. Sổ sách cũ đôi khi
 * ghi theo lịch khác nên vẫn cho lưu, chỉ nhắc người nhập kiểm tra lại.
 */
export function flexDateWarning(fd: FlexDate, opts?: CalendarOptions): string | null {
  if (fd.cal !== 'lunar' || fd.y === undefined || fd.m === undefined) return null;
  if (fd.y < MIN_YEAR || fd.y > MAX_YEAR) return null;
  const year = `năm ${canChiOfYear(fd.y)} (${fd.y})`;
  if (fd.leap && leapMonthOf(fd.y, opts) !== fd.m) return `Theo lịch, ${year} không có tháng ${fd.m} nhuận`;
  if (fd.d === undefined) return null;
  const days = lunarMonthDays(fd.y, fd.m, fd.leap ?? false, opts);
  if (days !== null && fd.d > days) {
    return `Theo lịch, tháng ${fd.m}${fd.leap ? ' nhuận' : ''} âm lịch ${year} chỉ có ${days} ngày`;
  }
  return null;
}
