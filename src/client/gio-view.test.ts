import { describe, expect, it } from 'vitest';
import type { GioEntry } from '../shared/gio-list';
import {
  calendarFeedUrl,
  gioRange,
  googleCalendarUrl,
  groupByDay,
  monthGrid,
  readGioParams,
  relativeDayText,
  shiftMonth,
  webcalUrl,
} from './gio-view';

const today = { y: 2026, m: 12, d: 6 };

describe('tham số trang Ngày giỗ', () => {
  it('mặc định 30 ngày tới, tháng hiện tại', () => {
    expect(readGioParams(new URLSearchParams(''), today)).toEqual({ view: '30', month: { y: 2026, m: 12 }, chi: null });
    expect(readGioParams(new URLSearchParams('xem=thang&thang=2027-2&chi=abc'), today)).toEqual({
      view: 'thang',
      month: { y: 2027, m: 2 },
      chi: 'abc',
    });
    expect(readGioParams(new URLSearchParams('xem=7&thang=2027-13'), today)).toMatchObject({
      view: '30',
      month: { y: 2026, m: 12 },
    });
  });

  it('khoảng ngày', () => {
    expect(gioRange({ view: '30', month: today, chi: null }, today)).toEqual({ from: today, to: { y: 2027, m: 1, d: 4 } });
    expect(gioRange({ view: 'thang', month: { y: 2028, m: 2 }, chi: null }, today)).toEqual({
      from: { y: 2028, m: 2, d: 1 },
      to: { y: 2028, m: 2, d: 29 },
    });
  });

  it('chuyển tháng', () => {
    expect(shiftMonth({ y: 2026, m: 12 }, 1)).toEqual({ y: 2027, m: 1 });
    expect(shiftMonth({ y: 2027, m: 1 }, -1)).toEqual({ y: 2026, m: 12 });
  });
});

describe('lịch tháng', () => {
  it('thứ hai đầu tuần', () => {
    // 1/12/2026 là thứ ba
    const weeks = monthGrid(2026, 12);
    expect(weeks[0]!.map((c) => c?.d ?? null)).toEqual([null, 1, 2, 3, 4, 5, 6]);
    expect(weeks.at(-1)!.map((c) => c?.d ?? null)).toEqual([28, 29, 30, 31, null, null, null]);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    // 1/2/2027 là thứ hai
    expect(monthGrid(2027, 2)[0]![0]).toEqual({ y: 2027, m: 2, d: 1 });
  });
});

it('gom theo ngày', () => {
  const e = (id: string, d: number) => ({ person: { id }, date: { y: 2026, m: 12, d } }) as unknown as GioEntry;
  const days = groupByDay([e('a', 7), e('b', 7), e('c', 9)]);
  expect(days.map((g) => [g.key, g.entries.map((x) => x.person.id)])).toEqual([
    ['2026-12-07', ['a', 'b']],
    ['2026-12-09', ['c']],
  ]);
});

it('link lịch', () => {
  const url = calendarFeedUrl('https://giapha.example.workers.dev', 'tok', 'p 1');
  expect(url).toBe('https://giapha.example.workers.dev/cal/tok.ics?chi=p%201');
  expect(webcalUrl(url)).toBe('webcal://giapha.example.workers.dev/cal/tok.ics?chi=p%201');
  expect(googleCalendarUrl(calendarFeedUrl('https://g.example', 'tok'))).toBe(
    'https://calendar.google.com/calendar/render?cid=webcal%3A%2F%2Fg.example%2Fcal%2Ftok.ics',
  );
});

it('số ngày còn lại', () => {
  const t = (d: number) => relativeDayText({ y: 2026, m: 12, d }, today);
  expect([t(6), t(7), t(16), t(5), t(1)]).toEqual(['hôm nay', 'ngày mai', 'còn 10 ngày', 'hôm qua', '5 ngày trước']);
});
