/**
 * Ghi file lịch iCalendar (RFC 5545) cho các sự kiện cả ngày.
 */
import { addDays, type SolarDate } from '../shared/lunar';

export interface IcsAlarm {
  /** Thời điểm nhắc so với đầu ngày diễn ra sự kiện, ví dụ "-PT15H" (9 giờ sáng hôm trước). */
  trigger: string;
  description: string;
}

export interface IcsEvent {
  /** Định danh ổn định: cùng sự kiện qua các lần tải lịch phải giữ nguyên. */
  uid: string;
  /** Sự kiện cả ngày. */
  date: SolarDate;
  summary: string;
  description?: string;
  url?: string;
  alarms?: IcsAlarm[];
}

export interface IcsCalendar {
  name: string;
  description?: string;
  /** Ứng dụng lịch nên tải lại sau bao lâu, dạng ISO 8601, ví dụ "PT12H". */
  refreshInterval?: string;
  events: IcsEvent[];
  /** Thời điểm tạo file (DTSTAMP). */
  now: Date;
}

/** Thoát các ký tự đặc biệt trong giá trị dạng TEXT. */
export function escapeText(value: string): string {
  if (!/[\\;,\r\n]/.test(value)) return value;
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/**
 * Gập dòng dài hơn 75 byte (UTF-8): xuống dòng bằng CRLF rồi một dấu cách.
 * Không cắt giữa một ký tự (chữ tiếng Việt có dấu dài 2–3 byte).
 */
export function foldLine(line: string): string {
  // Phần lớn các dòng ngắn: mỗi đơn vị UTF-16 dài tối đa 3 byte.
  if (line.length * 3 <= 75) return line;
  if (line.length <= 75 && !/[^ -~]/.test(line)) return line;
  const parts: string[] = [];
  let start = 0;
  let bytes = 0;
  let limit = 75;
  for (let i = 0; i < line.length; i++) {
    const c = line.charCodeAt(i);
    // Cặp surrogate (ký tự ngoài BMP, ví dụ emoji) dài 4 byte và không được tách đôi.
    const pair = c >= 0xd800 && c <= 0xdbff && i + 1 < line.length;
    const len = c < 0x80 ? 1 : c < 0x800 ? 2 : pair ? 4 : 3;
    if (bytes + len > limit) {
      parts.push(line.slice(start, i));
      start = i;
      bytes = 0;
      // Dòng tiếp theo bắt đầu bằng dấu cách, nên chỉ còn 74 byte.
      limit = 74;
    }
    bytes += len;
    if (pair) i++;
  }
  parts.push(line.slice(start));
  return parts.join('\r\n ');
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');
const icsDate = (d: SolarDate) => `${pad(d.y, 4)}${pad(d.m)}${pad(d.d)}`;
const icsTimestamp = (t: Date) =>
  `${pad(t.getUTCFullYear(), 4)}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}${pad(t.getUTCSeconds())}Z`;

export function buildIcs(cal: IcsCalendar): string {
  const stamp = icsTimestamp(cal.now);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Gia pha//Ngay gio//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(cal.name)}`,
    'X-WR-TIMEZONE:Asia/Ho_Chi_Minh',
  ];
  if (cal.description) lines.push(`X-WR-CALDESC:${escapeText(cal.description)}`);
  if (cal.refreshInterval) {
    lines.push(`REFRESH-INTERVAL;VALUE=DURATION:${cal.refreshInterval}`, `X-PUBLISHED-TTL:${cal.refreshInterval}`);
  }
  for (const ev of cal.events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(ev.date)}`,
      `DTEND;VALUE=DATE:${icsDate(addDays(ev.date, 1))}`,
      `SUMMARY:${escapeText(ev.summary)}`,
    );
    if (ev.description) lines.push(`DESCRIPTION:${escapeText(ev.description)}`);
    if (ev.url) lines.push(`URL:${ev.url}`);
    // Sự kiện cả ngày không chiếm thời gian rảnh/bận.
    lines.push('TRANSP:TRANSPARENT');
    for (const alarm of ev.alarms ?? []) {
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `TRIGGER:${alarm.trigger}`,
        `DESCRIPTION:${escapeText(alarm.description)}`,
        'END:VALARM',
      );
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
