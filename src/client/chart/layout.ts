/**
 * Bố cục phả đồ: vị trí từng hộp, thẻ và đường nối (đơn vị px, gốc tọa độ tùy ý).
 *
 * Dùng thuật toán cây gọn (Reingold–Tilford, bản của d3-hierarchy) với khoảng
 * cách giữa hai hộp tính theo độ rộng thật của chúng, nên hộp có nhiều vợ/chồng
 * rộng hơn mà không chồng lên nhau. Các hộp cùng hàng có cùng tung độ.
 */
import { hierarchy, tree, type HierarchyPointNode } from 'd3-hierarchy';
import { childBoxes, type ChartBox, type ChartModel } from './model';

export const CARD_W = 152;
export const CARD_H = 76;
export const CARD_GAP = 6;
export const BOX_PAD = 5;
export const BOX_H = CARD_H + 2 * BOX_PAD;
export const REF_W = CARD_W;
export const REF_H = 56;
/** Khoảng trống giữa hai hàng (chỗ cho đường nối, nút thu gọn, ghi chú). */
export const ROW_GAP = 76;
export const ROW_H = BOX_H + ROW_GAP;
const SIBLING_GAP = 14;
const COUSIN_GAP = 30;
/** Thanh ngang nối các con nằm dưới hộp cha mẹ bao xa; mỗi cặp lệch thêm một chút để không trùng nhau. */
const BUS_OFFSET = 22;
const BUS_STEP = 7;
const BUS_MAX_STEPS = 5;
/** Bán kính bo góc của đường nối. */
const CORNER = 10;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlacedBox extends Rect {
  box: ChartBox;
  /** Có con (hoặc ô tham chiếu) để mở/thu gọn. */
  toggle: { open: boolean; count: number } | null;
}

export interface PlacedCard extends Rect {
  key: string;
  box: ChartBox;
  index: number;
  personId: string;
}

export interface ChartPath {
  key: string;
  d: string;
  dashed: boolean;
  bbox: Rect;
}

export interface ChartLayout {
  boxes: PlacedBox[];
  cards: PlacedCard[];
  paths: ChartPath[];
  bounds: Rect;
  /** Tung độ (mép trên hộp) của từng hàng đang hiện, theo thứ tự từ trên xuống. */
  rows: { depth: number; y: number }[];
  boxByKey: Map<string, PlacedBox>;
  cardByKey: Map<string, PlacedCard>;
  /** Các thẻ của một người (một người có thể xuất hiện nhiều chỗ, ví dụ là con và là vợ). */
  cardsOf: Map<string, PlacedCard[]>;
}

export function boxWidth(box: ChartBox): number {
  if (box.type === 'ref') return REF_W;
  const n = box.cards.length;
  return 2 * BOX_PAD + n * CARD_W + (n - 1) * CARD_GAP;
}

export function boxHeight(box: ChartBox): number {
  return box.type === 'ref' ? REF_H : BOX_H;
}

/** Hoành độ tâm thẻ thứ i so với mép trái hộp. */
function cardCenter(box: ChartBox, i: number): number {
  if (box.type === 'ref') return REF_W / 2;
  return BOX_PAD + i * (CARD_W + CARD_GAP) + CARD_W / 2;
}

/** Điểm giữa của các thẻ (một thẻ: giữa thẻ; hai thẻ kề nhau: khe giữa). */
function anchorX(box: ChartBox, cards: number[]): number {
  const xs = cards.map((i) => cardCenter(box, i));
  return (Math.min(...xs) + Math.max(...xs)) / 2;
}

const separation = (a: HierarchyPointNode<ChartBox>, b: HierarchyPointNode<ChartBox>) =>
  (boxWidth(a.data) + boxWidth(b.data)) / 2 + (a.parent === b.parent ? SIBLING_GAP : COUSIN_GAP);

const round = (n: number) => Math.round(n * 10) / 10;

/** Đường gấp khúc dọc – ngang – dọc từ (x, y) qua độ cao `midY` tới (toX, toY), hai góc bo tròn. */
function step(x: number, y: number, midY: number, toX: number, toY: number): string {
  const dx = toX - x;
  const r = Math.min(CORNER, Math.abs(dx) / 2, Math.abs(midY - y), Math.abs(toY - midY));
  // Gần như thẳng hàng: không vẽ góc
  if (r < 1) return `M${x} ${y}V${midY}H${toX}V${toY}`;
  const h = Math.sign(dx) * r;
  const v = Math.sign(toY - y) * r;
  return (
    `M${x} ${y}V${round(midY - v)}Q${x} ${midY} ${round(x + h)} ${midY}` +
    `H${round(toX - h)}Q${toX} ${midY} ${toX} ${round(midY + v)}V${toY}`
  );
}

function pathBBox(points: [number, number][]): Rect {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/**
 * Tính bố cục cho các hộp đang hiện.
 * @param isOpen hộp nào đang mở (hiện các con)
 */
export function layoutChart(model: ChartModel, isOpenByViewer: (box: ChartBox) => boolean): ChartLayout {
  const isOpen = (box: ChartBox) => model.locked.has(box.key) || isOpenByViewer(box);
  const boxes: PlacedBox[] = [];
  const placedByKey = new Map<string, PlacedBox>();
  const place = (box: ChartBox, cx: number, y: number, toggle: PlacedBox['toggle']) => {
    const w = boxWidth(box);
    const p: PlacedBox = { box, x: round(cx - w / 2), y, w, h: boxHeight(box), toggle };
    boxes.push(p);
    placedByKey.set(box.key, p);
    return p;
  };

  // ----- Con cháu (từ gốc xuống) -----
  const root = hierarchy(model.root, (b) => (isOpen(b) ? childBoxes(b) : null));
  const laid = tree<ChartBox>().nodeSize([1, ROW_H]).separation(separation)(root);
  laid.each((n) => {
    const count = childBoxes(n.data).length;
    const toggle = count > 0 && !model.locked.has(n.data.key) ? { open: isOpen(n.data), count } : null;
    place(n.data, n.x, n.data.depth * ROW_H, toggle);
  });

  // ----- Tổ tiên (từ gốc lên, cách xem quanh một người) -----
  const ancestorLinks: { from: PlacedBox; fromCard: number; to: PlacedBox }[] = [];
  if (model.root.ancestors.length > 0) {
    const up = hierarchy(model.root, (b) => b.ancestors.map((a) => a.box));
    const upLaid = tree<ChartBox>().nodeSize([1, ROW_H]).separation(separation)(up);
    const rootPlaced = placedByKey.get(model.root.key)!;
    const shift = rootPlaced.x + rootPlaced.w / 2 - upLaid.x;
    upLaid.each((n) => {
      if (n === upLaid) return;
      const placed = place(n.data, n.x + shift, n.data.depth * ROW_H, null);
      const parent = placedByKey.get(n.parent!.data.key)!;
      const fromCard = n.parent!.data.ancestors.find((a) => a.box === n.data)!.fromCard;
      ancestorLinks.push({ from: parent, fromCard, to: placed });
    });
  }

  // ----- Thẻ -----
  const cards: PlacedCard[] = [];
  for (const p of boxes) {
    p.box.cards.forEach((c, i) => {
      const x = p.box.type === 'ref' ? p.x : p.x + BOX_PAD + i * (CARD_W + CARD_GAP);
      const y = p.box.type === 'ref' ? p.y : p.y + BOX_PAD;
      const h = p.box.type === 'ref' ? REF_H : CARD_H;
      cards.push({ key: `${p.box.key}#${i}`, box: p.box, index: i, personId: c.personId, x, y, w: CARD_W, h });
    });
  }

  // ----- Đường nối cha mẹ → con -----
  const paths: ChartPath[] = [];
  for (const p of boxes) {
    if (!isOpen(p.box) || p.box.groups.length === 0) continue;
    p.box.groups.forEach((g, gi) => {
      const kids = g.children.map((c) => ({ kind: c.kind, placed: placedByKey.get(c.box.key) })).filter((k) => k.placed);
      if (kids.length === 0) return;
      const ax = round(p.x + anchorX(p.box, g.from));
      const ay = p.y + p.h;
      const busY = ay + BUS_OFFSET + Math.min(gi, BUS_MAX_STEPS) * BUS_STEP;
      // Đường vào con: tới giữa thẻ đầu (chính người con), không phải giữa cả hộp.
      const ends = kids.map((k) => ({ kind: k.kind, x: round(k.placed!.x + cardCenter(k.placed!.box, 0)), y: k.placed!.y }));
      const xs = [ax, ...ends.map((e) => e.x)];
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      let solid = '';
      let dashed = '';
      for (const e of ends) {
        const seg = step(ax, ay, busY, e.x, e.y);
        if (e.kind === 'biological') solid += seg;
        else dashed += seg;
      }
      const bbox = pathBBox([
        [minX, ay],
        [maxX, Math.max(...ends.map((e) => e.y))],
      ]);
      if (solid) paths.push({ key: `${p.box.key}/${g.unionId}`, d: solid, dashed: false, bbox });
      if (dashed) paths.push({ key: `${p.box.key}/${g.unionId}/d`, d: dashed, dashed: true, bbox });
    });
  }

  // ----- Đường nối con → cha mẹ phía trên (tổ tiên) -----
  for (const { from, fromCard, to } of ancestorLinks) {
    const sx = round(from.x + cardCenter(from.box, fromCard));
    const sy = from.y;
    const ex = round(to.x + anchorX(to.box, to.box.cards.length === 2 ? [0, 1] : [0]));
    const ey = to.y + to.h;
    const midY = sy - ROW_GAP / 2;
    paths.push({
      key: `${to.box.key}/up`,
      d: step(sx, sy, midY, ex, ey),
      dashed: false,
      bbox: pathBBox([
        [sx, sy],
        [ex, ey],
      ]),
    });
  }

  // ----- Khung bao, hàng -----
  const MARGIN = 40;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const rowSet = new Map<number, number>();
  for (const p of boxes) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + p.w);
    // chừa chỗ cho nút thu gọn và ghi chú dưới hộp
    maxY = Math.max(maxY, p.y + p.h + 30);
    rowSet.set(p.box.depth, p.y);
  }
  const bounds = { x: minX - MARGIN, y: minY - MARGIN, w: maxX - minX + 2 * MARGIN, h: maxY - minY + 2 * MARGIN };
  const rows = [...rowSet].map(([depth, y]) => ({ depth, y })).sort((a, b) => a.y - b.y);

  const cardByKey = new Map(cards.map((c) => [c.key, c]));
  const cardsOf = new Map<string, PlacedCard[]>();
  for (const c of cards) {
    if (c.box.type === 'ref') continue;
    const list = cardsOf.get(c.personId);
    if (list) list.push(c);
    else cardsOf.set(c.personId, [c]);
  }
  return { boxes, cards, paths, bounds, rows, boxByKey: placedByKey, cardByKey, cardsOf };
}

export function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
