import { describe, expect, it } from 'vitest';
import { buildAroundModel, buildClanModel, childBoxes, pathTo, relativeRowLabel, type ChartBox, type ChartModel } from './model';
import { child, makeIndex, sampleIndex, union } from '../../shared/test-data';

const cards = (box: ChartBox) => box.cards.map((c) => (c.label ? `${c.personId} (${c.label})` : c.personId));
const kids = (box: ChartBox) => childBoxes(box).map((b) => (b.ref ? `→${b.cards[0]!.personId}` : b.cards[0]!.personId));
const homeOf = (m: ChartModel, id: string) => m.home.get(id)!;

describe('phả đồ dòng họ', () => {
  it('hộp gồm người và các vợ theo thứ tự; con nối từ đúng cặp', () => {
    const m = buildClanModel(sampleIndex(), { patrilineal: false })!;
    expect(cards(m.root)).toEqual(['A (Thủy tổ)', 'B (Vợ cả)', 'C (Vợ hai)']);
    expect(m.root.groups.map((g) => [g.unionId, g.from, g.children.map((c) => `${c.box.cards[0]!.personId}:${c.kind}`)])).toEqual([
      ['AB', [1], ['D:biological', 'E:biological']],
      ['AC', [2], ['F:biological', 'G:adopted', 'S:step']],
    ]);
    // Một vợ: đường nối đi từ khe giữa hai vợ chồng
    expect(cards(homeOf(m, 'D'))).toEqual(['D', 'H (Vợ)']);
    expect(homeOf(m, 'D').groups[0]!.from).toEqual([0, 1]);
    // Cặp chỉ có một người: nối từ chính người đó
    expect(homeOf(m, 'F').groups[0]!.from).toEqual([0]);
    expect(cards(homeOf(m, 'G'))).toEqual(['G (Con nuôi)']);
  });

  it('con riêng của vợ chỉ ghi tên, không vẽ tiếp và không coi là người trong họ', () => {
    const m = buildClanModel(sampleIndex(), { patrilineal: false })!;
    const s = childBoxes(m.root).find((b) => b.cards[0]!.personId === 'S')!;
    expect(cards(s)).toEqual(['S (Con riêng)']);
    expect(s.groups).toEqual([]);
    expect(m.home.has('S')).toBe(false);
  });

  it('hàng của mỗi người khớp với đời đã tính', () => {
    const index = sampleIndex();
    const m = buildClanModel(index, { patrilineal: false })!;
    for (const [id, box] of m.home) expect(box.depth, id).toBe(index.generation(id)! - 1);
  });

  it('anh em họ lấy nhau: con chỉ vẽ một lần, chỗ kia là ô tham chiếu', () => {
    const m = buildClanModel(sampleIndex(), { patrilineal: false })!;
    expect(kids(homeOf(m, 'I'))).toEqual(['M']);
    expect(cards(homeOf(m, 'L'))).toEqual(['L', 'I (Chồng)']);
    const ref = childBoxes(homeOf(m, 'L'))[0]!;
    expect(ref).toMatchObject({ type: 'ref', ref: 'children', depth: 3 });
    expect(ref.cards[0]!.personId).toBe('I');
    expect(m.appearances.get('I')!.map((b) => b.key)).toEqual(['f:I', 'f:L']);
  });

  it('một người là con của hai cặp trong họ: vẽ ở chỗ đầu, chỗ sau là tham chiếu', () => {
    const index = makeIndex({
      persons: ['A', 'B', 'C', 'X'],
      unions: [union('A0', 'A', null), union('B0', 'B', null), union('C0', 'C', null)],
      children: [child('A0', 'B', 1), child('A0', 'C', 2), child('B0', 'X', 1), child('C0', 'X', 1, 'adopted')],
    });
    const m = buildClanModel(index, { patrilineal: false })!;
    expect(kids(homeOf(m, 'B'))).toEqual(['X']);
    expect(kids(homeOf(m, 'C'))).toEqual(['→X']);
    const ref = childBoxes(homeOf(m, 'C'))[0]!;
    expect(ref).toMatchObject({ ref: 'person' });
    expect(cards(ref)).toEqual(['X (Con nuôi)']);
    expect(pathTo(homeOf(m, 'X')).map((b) => b.key)).toEqual(['f:A', 'f:B']);
  });

  it('chỉ dòng nam: con gái vẫn hiện kèm chồng, không vẽ tiếp con cháu bên ngoại', () => {
    const m = buildClanModel(sampleIndex(), { patrilineal: true })!;
    const e = homeOf(m, 'E');
    expect(cards(e)).toEqual(['E', 'J (Chồng)']);
    expect(e.groups).toEqual([]);
    expect(e.note).toBe('1 con (bên ngoại)');
    expect(m.home.has('K')).toBe(false);
    // L là con gái của F nhưng lấy I trong họ: con của họ vẫn được vẽ ở nhánh I
    expect(kids(homeOf(m, 'I'))).toEqual(['M']);
    expect(homeOf(m, 'L').note).toBeNull();
  });

  it('mở sẵn các hàng đầu khi cây lớn', () => {
    const index = sampleIndex();
    const all = buildClanModel(index, { patrilineal: false })!;
    expect([...all.byKey.values()].every((b) => all.defaultOpen(b))).toBe(true);
    // Hàng 1 có 7 thẻ trong 5 hộp (≈ 1240px), các hàng sau hẹp hơn.
    const fits = buildClanModel(index, { patrilineal: false, autoOpenWidth: 1250 })!;
    expect(fits.defaultOpen(homeOf(fits, 'I'))).toBe(true);
    // Hàng 1 đã quá rộng: chỉ mở thủy tổ (vẫn thấy hàng con)
    const narrow = buildClanModel(index, { patrilineal: false, autoOpenWidth: 1000 })!;
    expect(narrow.defaultOpen(narrow.root)).toBe(true);
    expect(narrow.defaultOpen(homeOf(narrow, 'D'))).toBe(false);
  });

  it('chưa chọn thủy tổ', () => {
    const index = makeIndex({ persons: ['A'], unions: [], children: [], root: null });
    expect(buildClanModel(index, { patrilineal: false })).toBeNull();
  });
});

describe('phả đồ quanh một người', () => {
  it('cha mẹ ở gốc, anh chị em cùng hàng, con cháu phía dưới, tổ tiên phía trên', () => {
    const m = buildAroundModel(sampleIndex(), 'D', { up: 2, down: 1 })!;
    expect(m.focusDepth).toBe(1);
    expect(m.root.type).toBe('couple');
    expect(cards(m.root)).toEqual(['A (Cha)', 'B (Mẹ)']);
    expect(m.root.groups[0]!.from).toEqual([0, 1]);
    expect(kids(m.root)).toEqual(['D', 'E']);
    expect(kids(homeOf(m, 'D'))).toEqual(['I']);
    // Tổ tiên: chỉ cha của A có trong dữ liệu
    expect(m.root.ancestors.map((a) => [a.fromCard, cards(a.box), a.box.depth])).toEqual([
      [0, ['P (Ông nội)', 'Q (Bà nội)'], -1],
    ]);
    // Mặc định: mở nhánh người đang xem tới đủ số đời, anh chị em thu gọn
    expect(m.defaultOpen(m.root)).toBe(true);
    expect(m.defaultOpen(homeOf(m, 'D'))).toBe(true);
    expect(m.defaultOpen(homeOf(m, 'E'))).toBe(false);
    expect(m.defaultOpen(homeOf(m, 'I'))).toBe(false);
  });

  it('dừng ở số đời đã chọn và ghi chú số con còn lại', () => {
    const m = buildAroundModel(sampleIndex(), 'D', { up: 1, down: 0 })!;
    expect(m.root.ancestors).toEqual([]);
    expect(homeOf(m, 'D').groups).toEqual([]);
    expect(homeOf(m, 'D').note).toBe('1 con');
  });

  it('người chưa có cha mẹ: gốc là chính người đó', () => {
    const m = buildAroundModel(sampleIndex(), 'P', { up: 3, down: 2 })!;
    expect(m.focusDepth).toBe(0);
    expect(cards(m.root)).toEqual(['P', 'Q (Vợ)']);
    expect(kids(m.root)).toEqual(['A']);
    expect(kids(homeOf(m, 'A'))).toEqual(['D', 'E', 'F', 'G', 'S']);
  });

  it('nhãn tổ tiên theo đời, người không tồn tại', () => {
    const index = makeIndex({
      persons: ['X', 'F', 'M:f', 'FF', 'FM:f', 'FFF', 'FFM:f', 'MF', 'MM:f'],
      unions: [union('u1', 'F', 'M'), union('u2', 'FF', 'FM'), union('u3', 'FFF', 'FFM'), union('u4', 'MF', 'MM')],
      children: [child('u1', 'X'), child('u2', 'F'), child('u3', 'FF'), child('u4', 'M')],
    });
    const m = buildAroundModel(index, 'X', { up: 3, down: 1 })!;
    const [paternal, maternal] = m.root.ancestors;
    expect(cards(paternal!.box)).toEqual(['FF (Ông nội)', 'FM (Bà nội)']);
    expect(cards(maternal!.box)).toEqual(['MF (Ông ngoại)', 'MM (Bà ngoại)']);
    expect(cards(paternal!.box.ancestors[0]!.box)).toEqual(['FFF (Cụ ông)', 'FFM (Cụ bà)']);
    expect(buildAroundModel(index, 'khong-co', { up: 1, down: 1 })).toBeNull();
  });

  it('tên hàng', () => {
    expect([-2, -1, 0, 1, 2, 9].map(relativeRowLabel)).toEqual(['Ông bà', 'Cha mẹ', 'Anh chị em', 'Con', 'Cháu', null]);
  });
});
