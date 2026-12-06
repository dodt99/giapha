import { describe, expect, it } from 'vitest';
import type { TreeIndex } from '../../shared/tree-index';
import type { Union, UnionChild } from '../../shared/types';
import { BOX_H, CARD_W, layoutChart, ROW_H, type ChartLayout } from './layout';
import { buildAroundModel, buildClanModel } from './model';
import { child, makeIndex, sampleIndex, union } from '../../shared/test-data';

/** Không có hai hộp cùng hàng chồng lên nhau. */
function expectNoOverlap(layout: ChartLayout) {
  const rows = new Map<number, ChartLayout['boxes']>();
  for (const b of layout.boxes) rows.set(b.y, [...(rows.get(b.y) ?? []), b]);
  for (const [y, boxes] of rows) {
    const sorted = [...boxes].sort((a, b) => a.x - b.x);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]!;
      expect(sorted[i]!.x, `hàng ${y}: ${prev.box.key} chồng lên ${sorted[i]!.box.key}`).toBeGreaterThanOrEqual(
        prev.x + prev.w + 10,
      );
    }
  }
}

const open = () => true;

describe('bố cục', () => {
  it('mỗi hàng một tung độ, hộp rộng theo số người, không chồng lấn', () => {
    const m = buildClanModel(sampleIndex(), { patrilineal: false })!;
    const layout = layoutChart(m, open);
    expectNoOverlap(layout);
    const root = layout.boxes.find((b) => b.box === m.root)!;
    expect(root).toMatchObject({ y: 0, h: BOX_H });
    expect(root.w).toBeGreaterThan(3 * CARD_W);
    expect(layout.rows.map((r) => r.y)).toEqual([0, ROW_H, 2 * ROW_H, 3 * ROW_H]);
    // Mọi hộp trong khung bao
    for (const b of layout.boxes) {
      expect(b.x).toBeGreaterThanOrEqual(layout.bounds.x);
      expect(b.x + b.w).toBeLessThanOrEqual(layout.bounds.x + layout.bounds.w);
    }
  });

  it('thu gọn: không vẽ con, nút ghi số con', () => {
    const m = buildClanModel(sampleIndex(), { patrilineal: false })!;
    const layout = layoutChart(m, (b) => b === m.root);
    expect(layout.boxes).toHaveLength(6);
    const d = layout.boxes.find((b) => b.box.key === 'f:D')!;
    expect(d.toggle).toEqual({ open: false, count: 1 });
    expect(layout.boxes.find((b) => b.box === m.root)!.toggle).toEqual({ open: true, count: 5 });
    // Con riêng không có nút
    expect(layout.boxes.find((b) => b.box.key.startsWith('s:'))!.toggle).toBeNull();
  });

  it('đường nối: mỗi cặp một đường, con nuôi/con riêng nét đứt', () => {
    const m = buildClanModel(sampleIndex(), { patrilineal: false })!;
    const layout = layoutChart(m, (b) => b === m.root);
    expect(layout.paths.map((p) => [p.key, p.dashed])).toEqual([
      ['f:A/AB', false],
      ['f:A/AC', false],
      ['f:A/AC/d', true],
    ]);
    // Đường của vợ cả bắt đầu từ giữa thẻ vợ cả, đi xuống các con
    const root = layout.boxes.find((b) => b.box === m.root)!;
    const wife1 = layout.cardByKey.get('f:A#1')!;
    expect(layout.paths[0]!.d.startsWith(`M${wife1.x + CARD_W / 2} ${root.y + root.h}V`)).toBe(true);
  });

  it('một người ở hai chỗ thì có hai thẻ', () => {
    const layout = layoutChart(buildClanModel(sampleIndex(), { patrilineal: false })!, open);
    expect(layout.cardsOf.get('I')!.map((c) => c.key)).toEqual(['f:I#0', 'f:L#1']);
    expect(layout.cardsOf.get('B')!.map((c) => c.key)).toEqual(['f:A#1']);
  });

  it('quanh một người: tổ tiên ở các hàng phía trên', () => {
    const index = makeIndex({
      persons: ['X', 'F', 'M:f', 'FF', 'FM:f', 'MF', 'MM:f'],
      unions: [union('u1', 'F', 'M'), union('u2', 'FF', 'FM'), union('u4', 'MF', 'MM')],
      children: [child('u1', 'X'), child('u2', 'F'), child('u4', 'M')],
    });
    const m = buildAroundModel(index, 'X', { up: 2, down: 1 })!;
    const layout = layoutChart(m, (b) => m.defaultOpen(b));
    expectNoOverlap(layout);
    const y = (key: string) => layout.boxes.find((b) => b.box.key === key)!.y;
    expect(y('c:u1')).toBe(0);
    expect(y('a:c:u1:0')).toBe(-ROW_H);
    expect(y('a:c:u1:1')).toBe(-ROW_H);
    // Ông bà nội bên trái ông bà ngoại
    const x = (key: string) => layout.boxes.find((b) => b.box.key === key)!.x;
    expect(x('a:c:u1:0')).toBeLessThan(x('a:c:u1:1'));
    expect(layout.paths.filter((p) => p.key.endsWith('/up'))).toHaveLength(2);
    // Cha mẹ của người đang xem luôn mở, không có nút thu gọn
    const root = layout.boxes.find((b) => b.box === m.root)!;
    expect(root.toggle).toBeNull();
    expect(layoutChart(m, () => false).boxes.some((b) => b.box.key === 'f:X')).toBe(true);
  });

  it('cây lớn ngẫu nhiên (nhiều vợ, nhiều con): không chồng lấn, đủ hộp', () => {
    const { index, count } = randomClan(1500, 7);
    const m = buildClanModel(index, { patrilineal: false })!;
    const t0 = performance.now();
    const layout = layoutChart(m, open);
    const ms = performance.now() - t0;
    expect(layout.boxes.length).toBe(m.byKey.size);
    expect(m.home.size).toBe(count);
    expectNoOverlap(layout);
    expect(ms).toBeLessThan(1000);
  });
});

/** Cây ngẫu nhiên có số liệu cố định theo `seed`: mỗi người con trai có 0–3 vợ, mỗi vợ 0–4 con. */
function randomClan(target: number, seed: number): { index: TreeIndex; count: number } {
  let s = seed;
  const rand = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  const persons: string[] = ['p0'];
  const unions: Union[] = [];
  const children: UnionChild[] = [];
  let clan = 1;
  const queue = ['p0'];
  while (queue.length && persons.length < target) {
    const p = queue.shift()!;
    const wives = Math.floor(rand() * 3.2);
    for (let w = 0; w < wives && persons.length < target; w++) {
      const wife = `w${persons.length}`;
      persons.push(`${wife}:f`);
      const u = union(`u${unions.length}`, p, wife, w + 1);
      unions.push(u);
      const n = Math.floor(rand() * 5);
      for (let k = 0; k < n && persons.length < target; k++) {
        const female = rand() < 0.4;
        const c = `c${persons.length}`;
        persons.push(female ? `${c}:f` : c);
        children.push(child(u.id, c, k + 1));
        clan++;
        if (!female) queue.push(c);
      }
    }
  }
  return { index: makeIndex({ persons, unions, children, root: 'p0' }), count: clan };
}
