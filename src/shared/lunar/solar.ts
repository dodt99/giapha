import { jdFromDate, jdToDate } from './astro';

/** Ngày dương lịch. Tháng 1–12. */
export interface SolarDate {
  y: number;
  m: number;
  d: number;
}

export function solarToJd(date: SolarDate): number {
  return jdFromDate(date.d, date.m, date.y);
}

export function jdToSolar(jd: number): SolarDate {
  const [d, m, y] = jdToDate(jd);
  return { y, m, d };
}

export function isLeapSolarYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInSolarMonth(y: number, m: number): number {
  if (m === 2) return isLeapSolarYear(y) ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

export function isValidSolarDate(date: SolarDate): boolean {
  const { y, m, d } = date;
  return (
    Number.isInteger(y) &&
    Number.isInteger(m) &&
    Number.isInteger(d) &&
    m >= 1 &&
    m <= 12 &&
    d >= 1 &&
    d <= daysInSolarMonth(y, m)
  );
}

export function addDays(date: SolarDate, days: number): SolarDate {
  return jdToSolar(solarToJd(date) + days);
}

/** Số âm nếu a trước b, 0 nếu trùng ngày, số dương nếu a sau b. */
export function compareSolar(a: SolarDate, b: SolarDate): number {
  return solarToJd(a) - solarToJd(b);
}

/** Định dạng ISO yyyy-mm-dd. */
export function formatIsoDate(date: SolarDate): string {
  const pad = (n: number, w: number) => String(n).padStart(w, '0');
  return `${pad(date.y, 4)}-${pad(date.m, 2)}-${pad(date.d, 2)}`;
}
