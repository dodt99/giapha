/** Phần tính toán của trang Ngày giỗ (không phụ thuộc React), để test riêng. */
import { formatSolar, weekdayOf, type GioEntry } from '../shared/gio-list';
import {
  addDays,
  canChiOfYear,
  daysInSolarMonth,
  formatIsoDate,
  solarToJd,
  solarToLunar,
  type CalendarOptions,
  type SolarDate,
} from '../shared/lunar';

export type GioView = '30' | '90' | 'thang';

export interface GioParams {
  view: GioView;
  /** Tháng đang xem (khi view = 'thang'). */
  month: { y: number; m: number };
  /** Người đứng đầu chi đang lọc. */
  chi: string | null;
}

/** Đọc ?xem=30|90|thang&thang=2026-12&chi=<id>. */
export function readGioParams(params: URLSearchParams, today: SolarDate): GioParams {
  const xem = params.get('xem');
  const view: GioView = xem === '90' || xem === 'thang' ? xem : '30';
  const match = /^(\d{4})-(\d{1,2})$/.exec(params.get('thang') ?? '');
  const y = match ? Number(match[1]) : NaN;
  const m = match ? Number(match[2]) : NaN;
  const month = y >= 1800 && y <= 2199 && m >= 1 && m <= 12 ? { y, m } : { y: today.y, m: today.m };
  return { view, month, chi: params.get('chi') || null };
}

/** "Thứ tư, 23/12/2026 · ngày 15 tháng 11 năm Bính Ngọ âm lịch". */
export function fullDateText(date: SolarDate, calendar: CalendarOptions): string {
  const l = solarToLunar(date, calendar);
  const lunar = l ? ` · ngày ${l.d} tháng ${l.m}${l.leap ? ' nhuận' : ''} năm ${canChiOfYear(l.y)} âm lịch` : '';
  return `${weekdayOf(date)}, ${formatSolar(date)}${lunar}`;
}

export const monthParam = ({ y, m }: { y: number; m: number }) => `${y}-${String(m).padStart(2, '0')}`;

export function shiftMonth({ y, m }: { y: number; m: number }, delta: number): { y: number; m: number } {
  const i = y * 12 + (m - 1) + delta;
  return { y: Math.floor(i / 12), m: (i % 12) + 1 };
}

/** Khoảng ngày (tính cả hai đầu) của một cách xem. */
export function gioRange(params: GioParams, today: SolarDate): { from: SolarDate; to: SolarDate } {
  if (params.view === 'thang') {
    const { y, m } = params.month;
    return { from: { y, m, d: 1 }, to: { y, m, d: daysInSolarMonth(y, m) } };
  }
  return { from: today, to: addDays(today, Number(params.view) - 1) };
}

/**
 * Các tuần của một tháng (thứ hai đầu tuần, như lịch Việt Nam). Ô ngoài tháng là null.
 */
export function monthGrid(y: number, m: number): (SolarDate | null)[][] {
  const first = { y, m, d: 1 };
  // solarToJd + 1 chia 7: 0 = chủ nhật. Đổi sang 0 = thứ hai.
  const lead = (solarToJd(first) + 1 + 6) % 7;
  const cells: (SolarDate | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInSolarMonth(y, m); d++) cells.push({ y, m, d });
  while (cells.length % 7) cells.push(null);
  const weeks: (SolarDate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export interface GioDay {
  date: SolarDate;
  /** yyyy-mm-dd, dùng làm khóa và id để cuộn tới. */
  key: string;
  entries: GioEntry[];
}

/** Gom danh sách giỗ (đã sắp theo ngày) thành từng ngày. */
export function groupByDay(entries: readonly GioEntry[]): GioDay[] {
  const days: GioDay[] = [];
  for (const entry of entries) {
    const key = formatIsoDate(entry.date);
    const last = days[days.length - 1];
    if (last?.key === key) last.entries.push(entry);
    else days.push({ date: entry.date, key, entries: [entry] });
  }
  return days;
}

/** "hôm nay", "ngày mai", "còn 5 ngày", "hôm qua", "3 ngày trước". */
export function relativeDayText(date: SolarDate, today: SolarDate): string {
  const days = solarToJd(date) - solarToJd(today);
  if (days === 0) return 'hôm nay';
  if (days === 1) return 'ngày mai';
  if (days > 1) return `còn ${days} ngày`;
  if (days === -1) return 'hôm qua';
  return `${-days} ngày trước`;
}

// ---------- Link lịch ----------

/** Link lịch iCal; `chi` chỉ lấy ngày giỗ của một chi. */
export function calendarFeedUrl(origin: string, token: string, chi?: string | null): string {
  return `${origin}/cal/${token}.ics${chi ? `?chi=${encodeURIComponent(chi)}` : ''}`;
}

/** webcal://… để điện thoại, máy Mac mở thẳng ứng dụng lịch và đăng ký. */
export const webcalUrl = (feedUrl: string) => feedUrl.replace(/^https?:\/\//, 'webcal://');

/** Mở Google Calendar với hộp thoại thêm lịch từ link. */
export const googleCalendarUrl = (feedUrl: string) =>
  `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalUrl(feedUrl))}`;
