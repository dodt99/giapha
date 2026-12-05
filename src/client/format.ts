import type { FlexDate } from '../shared/flexdate';
import { gioAnchorOf, nextGio, type GioAnchor, type GioOccurrence, type GioRules } from '../shared/gio';
import { solarToJd, type CalendarOptions, type SolarDate } from '../shared/lunar';

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

export function todaySolar(now = new Date()): SolarDate {
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

export const formatSolar = (s: SolarDate) => `${s.d}/${s.m}/${s.y}`;

export const weekdayOf = (s: SolarDate) => WEEKDAYS[new Date(s.y, s.m - 1, s.d).getDay()]!;

export function gioAnchorText(anchor: GioAnchor): string {
  return `ngày ${anchor.d} tháng ${anchor.m}${anchor.leap ? ' nhuận' : ''} âm lịch`;
}

export interface GioInfo {
  anchor: GioAnchor;
  next: (GioOccurrence & { daysUntil: number }) | null;
}

/** Ngày giỗ và lần giỗ sắp tới của một người (null nếu chưa đủ thông tin ngày mất). */
export function gioInfo(
  death: FlexDate | null,
  calendar: CalendarOptions,
  rules: GioRules,
  today = todaySolar(),
): GioInfo | null {
  const anchor = gioAnchorOf(death, calendar);
  if (!anchor) return null;
  const next = nextGio(anchor, today, rules);
  return { anchor, next: next ? { ...next, daysUntil: solarToJd(next.date) - solarToJd(today) } : null };
}

export function daysUntilText(days: number): string {
  if (days === 0) return 'hôm nay';
  if (days === 1) return 'ngày mai';
  return `còn ${days} ngày`;
}

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
