import { describe, expect, it } from 'vitest';
import type { FlexDate } from './flexdate';
import {
  anchorShortText,
  anniversaryText,
  branchMembers,
  formatSolar,
  gioEntriesBetween,
  relationToClan,
  weekdayOf,
} from './gio-list';
import { formatIsoDate } from './lunar';
import { child, makeIndex, sampleIndex, union } from './test-data';
import { buildTreeIndex } from './tree-index';

/** Phả đồ mẫu (xem test-data.ts) với ngày mất của một số người. */
function indexWithDeaths(deaths: Record<string, FlexDate | 'alive'>) {
  const { tree } = sampleIndex();
  return buildTreeIndex({
    ...tree,
    persons: tree.persons.map((p) => {
      const d = deaths[p.id];
      if (d === undefined) return p;
      return d === 'alive' ? { ...p, living: 'alive' as const } : { ...p, living: 'deceased' as const, death: d };
    }),
  });
}

const lunar = (m: number, d: number, y?: number): FlexDate => ({ cal: 'lunar', m, d, ...(y ? { y } : {}) });

describe('gioEntriesBetween', () => {
  const index = indexWithDeaths({
    A: lunar(3, 12, 2024), // 12/3 Ất Tỵ = 9/4/2025, giỗ đầu
    B: lunar(3, 1), // 1/3 = 29/3/2025
    H: lunar(3, 12), // cùng ngày với A
    C: 'alive',
    S: lunar(3, 1),
    M: { cal: 'solar', y: 2020, m: 5, d: 3 }, // 11/4 Canh Tý → 8/5/2025
    P: lunar(8, 15),
  });
  const from = { y: 2025, m: 3, d: 20 };
  const to = { y: 2025, m: 4, d: 20 };

  it('sắp theo ngày, cùng ngày thì theo đời; kèm đời và quan hệ với họ', () => {
    const list = gioEntriesBetween(index, from, to);
    expect(list.map((e) => [e.person.id, formatIsoDate(e.date), e.generation ?? null, e.relation])).toEqual([
      ['B', '2025-03-29', 1, 'Vợ cả của Người A'],
      ['S', '2025-03-29', 2, null],
      ['A', '2025-04-09', 1, null],
      ['H', '2025-04-09', 2, 'Vợ của Người D'],
    ]);
    const a = list.find((e) => e.person.id === 'A')!;
    expect(a.yearsSinceDeath).toBe(1);
    expect(formatIsoDate(a.tienThuong)).toBe('2025-04-08');
    expect(anchorShortText(a.anchor)).toBe('12/3 âm lịch');
  });

  it('ngày mất dương lịch được đổi ra âm lịch; người còn sống không có giỗ', () => {
    const list = gioEntriesBetween(index, { y: 2025, m: 5, d: 1 }, { y: 2025, m: 5, d: 31 });
    expect(list.map((e) => [e.person.id, formatIsoDate(e.date), e.yearsSinceDeath])).toEqual([['M', '2025-05-08', 5]]);
    expect(gioEntriesBetween(index, from, { y: 2026, m: 12, d: 31 }).some((e) => e.person.id === 'C')).toBe(false);
  });

  it('lọc theo chi', () => {
    const list = gioEntriesBetween(index, from, to, branchMembers(index, 'D'));
    expect(list.map((e) => e.person.id)).toEqual(['H']);
  });
});

describe('branchMembers', () => {
  const index = sampleIndex();

  it('gồm người đứng đầu chi, con cháu ruột và nuôi, vợ/chồng; không có con riêng', () => {
    expect([...branchMembers(index, 'A')].sort()).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'].sort());
    expect([...branchMembers(index, 'E')].sort()).toEqual(['E', 'J', 'K']);
    expect([...branchMembers(index, 'M')]).toEqual(['M']);
  });

  it('anh em họ lấy nhau: con chung chỉ tính một lần', () => {
    expect([...branchMembers(index, 'F')].sort()).toEqual(['F', 'I', 'L', 'M']);
  });
});

describe('nhãn', () => {
  it('quan hệ của vợ/chồng với người trong họ', () => {
    const index = sampleIndex();
    expect(relationToClan(index, index.person('C')!)).toBe('Vợ hai của Người A');
    expect(relationToClan(index, index.person('J')!)).toBe('Chồng của Người E');
    expect(relationToClan(index, index.person('D')!)).toBeNull();
    expect(relationToClan(index, index.person('Q')!)).toBeNull();
  });

  it('một vợ và một nhóm con chưa rõ mẹ: vẫn là "Vợ", không thành "Vợ cả"', () => {
    const index = makeIndex({
      persons: ['A', 'B:f', 'D', 'E'],
      unions: [union('AB', 'A', 'B'), union('A0', 'A', null)],
      children: [child('AB', 'D', 1), child('A0', 'E', 1)],
    });
    expect(relationToClan(index, index.person('B')!)).toBe('Vợ của Người A');
  });

  it('lần giỗ', () => {
    expect([undefined, 0, 1, 2, 3, 40].map(anniversaryText)).toEqual([null, null, 'giỗ đầu', 'giỗ hết', 'năm thứ 3', 'năm thứ 40']);
    expect(anchorShortText({ m: 2, d: 5, leap: true })).toBe('5/2 nhuận âm lịch');
  });
});

describe('định dạng ngày', () => {
  it('thứ trong tuần', () => {
    expect(weekdayOf({ y: 2026, m: 12, d: 6 })).toBe('Chủ nhật');
    expect(weekdayOf({ y: 2000, m: 1, d: 1 })).toBe('Thứ bảy');
    expect(weekdayOf({ y: 1945, m: 9, d: 2 })).toBe('Chủ nhật');
    expect(formatSolar({ y: 2026, m: 2, d: 17 })).toBe('17/2/2026');
  });
});
