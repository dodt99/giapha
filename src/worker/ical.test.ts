import { describe, expect, it } from 'vitest';
import type { FlexDate } from '../shared/flexdate';
import { formatIsoDate, lunarToSolar } from '../shared/lunar';
import { sampleIndex } from '../shared/test-data';
import { buildTreeIndex } from '../shared/tree-index';
import { buildIcs, escapeText, foldLine } from './ical';
import { calendarWindow, gioCalendar, vietnamToday } from './services/calendar';

const utf8 = (s: string) => new TextEncoder().encode(s).length;
/** Mở các dòng đã gập (RFC 5545 §3.1). */
const unfold = (ics: string) => ics.replace(/\r\n /g, '');

describe('ghi file iCal', () => {
  it('thoát ký tự đặc biệt', () => {
    expect(escapeText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
  });

  it('gập dòng theo byte, không cắt giữa chữ có dấu', () => {
    const line = `SUMMARY:${'Giỗ cụ Nguyễn Văn Ất – ngày 12/3 âm lịch '.repeat(6)}`;
    const folded = foldLine(line);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(3);
    for (const part of parts) expect(utf8(part)).toBeLessThanOrEqual(75);
    expect(parts.slice(1).every((p) => p.startsWith(' '))).toBe(true);
    expect(unfold(folded)).toBe(line);
    expect(foldLine('ngắn')).toBe('ngắn');
    // Ký tự ngoài BMP (4 byte) không bị tách đôi
    const emoji = `DESCRIPTION:${'🌸'.repeat(40)}`;
    for (const part of foldLine(emoji).split('\r\n')) expect(utf8(part)).toBeLessThanOrEqual(75);
    expect(unfold(foldLine(emoji))).toBe(emoji);
  });

  it('sự kiện cả ngày, dòng kết thúc bằng CRLF', () => {
    const ics = buildIcs({
      name: 'Ngày giỗ – Họ Nguyễn',
      refreshInterval: 'PT12H',
      now: new Date(Date.UTC(2026, 11, 6, 3, 4, 5)),
      events: [
        {
          uid: 'x@giapha',
          date: { y: 2026, m: 12, d: 31 },
          summary: 'Giỗ A',
          description: 'Dòng 1\nDòng 2',
          url: 'https://example.com/nguoi/x',
          alarms: [{ trigger: '-PT15H', description: 'Ngày mai giỗ A' }],
        },
      ],
    });
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '').includes('\n')).toBe(false);
    const lines = unfold(ics).split('\r\n');
    expect(lines).toEqual(
      expect.arrayContaining([
        'X-WR-CALNAME:Ngày giỗ – Họ Nguyễn',
        'REFRESH-INTERVAL;VALUE=DURATION:PT12H',
        'DTSTAMP:20261206T030405Z',
        'DTSTART;VALUE=DATE:20261231',
        'DTEND;VALUE=DATE:20270101',
        'DESCRIPTION:Dòng 1\\nDòng 2',
        'TRIGGER:-PT15H',
      ]),
    );
    expect(lines.indexOf('BEGIN:VALARM')).toBeGreaterThan(lines.indexOf('BEGIN:VEVENT'));
  });
});

describe('lịch ngày giỗ', () => {
  function index(deaths: Record<string, FlexDate | 'alive'>, clanName = 'Họ Nguyễn') {
    const { tree } = sampleIndex();
    return buildTreeIndex({
      ...tree,
      settings: { ...tree.settings, clanName },
      persons: tree.persons.map((p) => {
        const d = deaths[p.id];
        if (d === undefined) return p;
        return d === 'alive' ? { ...p, living: 'alive' as const } : { ...p, living: 'deceased' as const, death: d };
      }),
    });
  }
  const now = new Date(Date.UTC(2026, 11, 6, 1)); // 8 giờ sáng 6/12/2026 giờ Việt Nam
  const events = (ics: string) =>
    unfold(ics)
      .split('BEGIN:VEVENT')
      .slice(1)
      .map((block) =>
        Object.fromEntries(
          block
            .split('BEGIN:VALARM')[0]!
            .split('\r\n')
            .filter((l) => /^[A-Z-]+[:;]/.test(l))
            .map((l) => {
              const i = l.search(/[:;]/);
              return [l.slice(0, i), l.slice(l.indexOf(':') + 1)];
            }),
        ),
      );

  const origin = 'https://gp.example';
  const lunarDay = (y: number, m: number, d: number) =>
    formatIsoDate(lunarToSolar({ y, m, d, leap: false })!).replace(/-/g, '');

  it('liệt kê ngày giỗ từ đầu tháng trước đến hết tháng thứ 12 sau tháng này', () => {
    const deaths = { A: { cal: 'lunar', m: 3, d: 12 }, D: { cal: 'lunar', m: 10, d: 15 }, C: 'alive' } as const;
    const ics = gioCalendar(index(deaths), { origin, now });
    const list = events(ics);
    // 12/3 năm 2026 (28/4/2026) đã qua, trước đầu tháng 11/2026
    expect(list.map((e) => [e.UID, e.DTSTART])).toEqual([
      ['gio-D-2026@giapha', lunarDay(2026, 10, 15)],
      ['gio-A-2027@giapha', '20270418'],
      ['gio-D-2027@giapha', lunarDay(2027, 10, 15)],
    ]);
    expect(list[1]).toMatchObject({
      SUMMARY: 'Giỗ Người A (đời 1) – 12/3 âm lịch',
      URL: 'https://gp.example/nguoi/A',
      DESCRIPTION: 'Ngày mất: 12/3 âm lịch\\nTiên thường: Thứ bảy\\, 17/4/2027\\nHồ sơ: https://gp.example/nguoi/A',
    });
    expect(unfold(ics)).toContain('X-WR-CALNAME:Ngày giỗ – Họ Nguyễn');
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(6);
  });

  it('giỗ đầu, giỗ hết, năm mất; người thiếu ngày mất không có trong lịch', () => {
    const deaths = {
      B: { cal: 'lunar', y: 2026, m: 1, d: 10 },
      E: { cal: 'lunar', y: 2025, m: 3, d: 1 },
      F: { cal: 'lunar', y: 2000, m: 11, d: 2 },
      D: { cal: 'lunar', m: 5 },
    } as const;
    const list = events(gioCalendar(index(deaths), { origin, now }));
    expect(list.map((e) => e.SUMMARY)).toEqual([
      'Giỗ Người F (đời 2) – 2/11 âm lịch',
      'Giỗ đầu Người B (đời 1) – 10/1 âm lịch',
      'Giỗ hết Người E (đời 2) – 1/3 âm lịch',
      'Giỗ Người F (đời 2) – 2/11 âm lịch',
    ]);
    expect(list[0]!.DESCRIPTION).toContain('Ngày mất: 2/11 âm lịch năm Canh Thìn (2000)\\nGiỗ năm thứ 26 từ khi mất');
  });

  it('lịch của một chi', () => {
    const deaths = { A: { cal: 'lunar', m: 3, d: 12 }, H: { cal: 'lunar', m: 4, d: 1 } } as const;
    const ics = unfold(gioCalendar(index(deaths), { origin, now, branchHeadId: 'D' }));
    expect(ics).toContain('X-WR-CALNAME:Ngày giỗ – chi Người D');
    expect(ics).toContain('SUMMARY:Giỗ Người H');
    expect(ics).not.toContain('Người A');
  });

  it('khoảng thời gian của lịch', () => {
    expect(calendarWindow({ y: 2026, m: 12, d: 6 })).toEqual({
      from: { y: 2026, m: 11, d: 1 },
      to: { y: 2027, m: 12, d: 31 },
    });
    expect(calendarWindow({ y: 2027, m: 1, d: 15 })).toEqual({
      from: { y: 2026, m: 12, d: 1 },
      to: { y: 2028, m: 1, d: 31 },
    });
    expect(calendarWindow({ y: 2027, m: 2, d: 28 }).to).toEqual({ y: 2028, m: 2, d: 29 });
  });

  it('ngày theo giờ Việt Nam', () => {
    expect(vietnamToday(new Date(Date.UTC(2026, 11, 31, 16, 59)))).toEqual({
      y: 2026,
      m: 12,
      d: 31,
    });
    expect(vietnamToday(new Date(Date.UTC(2026, 11, 31, 17, 0)))).toEqual({
      y: 2027,
      m: 1,
      d: 1,
    });
  });
});
