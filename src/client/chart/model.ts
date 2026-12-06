/**
 * Mô hình phả đồ: chuyển dữ liệu gia phả thành các "hộp" để vẽ.
 *
 * - Hộp `family`: một người cùng các vợ/chồng (theo thứ tự hôn nhân). Con nối
 *   từ đúng cặp sinh ra mình, xếp theo thứ tự con.
 * - Hộp `couple`: một cặp cha mẹ (gốc và phần tổ tiên của cách xem quanh một người).
 * - Hộp `ref`: ô tham chiếu, khi người (hoặc các con của một cặp) đã được vẽ
 *   đầy đủ ở chỗ khác; bấm vào để nhảy tới.
 *
 * Duyệt theo chiều rộng nên mỗi người được vẽ đầy đủ ở chỗ nông nhất (đúng với
 * đời đã tính), các lần gặp sau là ô tham chiếu.
 */
import {
  biologicalParentsOf,
  CHILD_KIND_LABELS,
  parentLabel,
  rankOf,
  spouseLabel,
  spouseOf,
  type TreeIndex,
} from '../../shared/tree-index';
import type { ChildKind, Gender, Union } from '../../shared/types';
import { capitalize } from '../format';

export interface ChartCard {
  personId: string;
  /** Nhãn nhỏ phía trên tên: "Vợ cả", "Cha", "Con nuôi", "Thủy tổ"… */
  label: string | null;
}

export interface ChartChild {
  box: ChartBox;
  kind: ChildKind;
}

/** Các con của một cặp hôn nhân trong hộp. */
export interface ChartGroup {
  unionId: string;
  /**
   * Thẻ mà đường nối tới các con xuất phát: một thẻ thì từ giữa thẻ đó, hai thẻ
   * thì từ khe giữa hai thẻ (vợ chồng).
   */
  from: number[];
  children: ChartChild[];
}

/** Cặp cha mẹ vẽ phía trên một thẻ (phần tổ tiên). */
export interface ChartAncestor {
  fromCard: number;
  box: ChartBox;
}

export interface ChartBox {
  key: string;
  type: 'family' | 'couple' | 'ref';
  cards: ChartCard[];
  /** Hàng thứ mấy tính từ gốc (gốc = 0, phần tổ tiên âm). */
  depth: number;
  parent: ChartBox | null;
  groups: ChartGroup[];
  ancestors: ChartAncestor[];
  /** Dòng ghi chú dưới hộp khi không vẽ tiếp con cháu, ví dụ "3 con (bên ngoại)". */
  note: string | null;
  /**
   * Ô tham chiếu: `person` là người này được vẽ đầy đủ ở chỗ khác; `children`
   * là các con của cặp được vẽ ở nhánh của người trong thẻ.
   */
  ref: 'person' | 'children' | null;
}

export interface ChartModel {
  root: ChartBox;
  byKey: Map<string, ChartBox>;
  /** Hộp chính của từng người (người đó là thẻ đầu, vẽ đầy đủ con cháu). */
  home: Map<string, ChartBox>;
  /** Mọi hộp (không kể ô tham chiếu) có thẻ của người đó, theo thứ tự gặp. */
  appearances: Map<string, ChartBox[]>;
  /** Hộp nào mặc định mở (khi người xem chưa tự mở/thu gọn). */
  defaultOpen: (box: ChartBox) => boolean;
  /** Hộp luôn mở, không thu gọn được (cha mẹ của người đang xem: thu gọn thì mất chính người đó). */
  locked: ReadonlySet<string>;
  /** Hàng của người đang xem (cách xem quanh một người); 0 với phả đồ dòng họ. */
  focusDepth: number;
}

/**
 * Độ rộng (px) tối đa của hàng rộng nhất khi mở sẵn phả đồ dòng họ: mở thêm hàng
 * mà phả đồ rộng quá thì các nhánh tản xa nhau, màn hình đầu tiên toàn chỗ trống.
 */
export const AUTO_OPEN_WIDTH = 3200;
/** Độ rộng ước lượng một thẻ người kèm khoảng cách (khớp gần đúng với layout). */
const APPROX_CARD_W = 160;
const APPROX_BOX_GAP = 24;

export function childBoxes(box: ChartBox): ChartBox[] {
  return box.groups.flatMap((g) => g.children.map((c) => c.box));
}

/** Các hộp tổ tiên trong cây (từ gốc xuống, không kể chính hộp đó). */
export function pathTo(box: ChartBox): ChartBox[] {
  const path: ChartBox[] = [];
  for (let b = box.parent; b; b = b.parent) path.unshift(b);
  return path;
}

const KIND_LABEL: Record<ChildKind, string | null> = {
  biological: null,
  adopted: capitalize(CHILD_KIND_LABELS.adopted),
  step: capitalize(CHILD_KIND_LABELS.step),
};

class Builder {
  readonly byKey = new Map<string, ChartBox>();
  readonly home = new Map<string, ChartBox>();
  readonly appearances = new Map<string, ChartBox[]>();
  /** Cặp hôn nhân đã được vẽ các con, và hộp đang giữ các con đó. */
  readonly claimed = new Map<string, ChartBox>();
  /** Hộp không vẽ tiếp con (chỉ dòng nam, hoặc chạm giới hạn số đời). */
  readonly stopped: ChartBox[] = [];
  private readonly index: TreeIndex;

  constructor(index: TreeIndex) {
    this.index = index;
  }

  private add(box: ChartBox): ChartBox {
    if (this.byKey.has(box.key)) throw new Error(`Trùng khóa hộp ${box.key}`);
    this.byKey.set(box.key, box);
    if (box.type !== 'ref') {
      for (const c of box.cards) {
        const list = this.appearances.get(c.personId);
        if (list) list.push(box);
        else this.appearances.set(c.personId, [box]);
      }
    }
    return box;
  }

  private box(key: string, type: ChartBox['type'], depth: number, parent: ChartBox | null, cards: ChartCard[]) {
    return this.add({ key, type, cards, depth, parent, groups: [], ancestors: [], note: null, ref: null });
  }

  /** Hộp một người cùng các vợ/chồng; người này coi như đã có "nhà". */
  family(personId: string, depth: number, parent: ChartBox | null, label: string | null): ChartBox {
    const cards: ChartCard[] = [{ personId, label }];
    const unions = this.index.unionsOf(personId);
    const coupleCount = unions.filter((u) => u.partner2Id !== null).length;
    for (const u of unions) {
      const spouseId = spouseOf(u, personId);
      const spouse = spouseId ? this.index.person(spouseId) : undefined;
      if (spouse) cards.push({ personId: spouse.id, label: spouseLabel(spouse.gender, rankOf(u, personId), coupleCount) });
    }
    const box = this.box(`f:${personId}`, 'family', depth, parent, cards);
    this.home.set(personId, box);
    return box;
  }

  /** Hộp một cặp cha mẹ. */
  couple(key: string, union: Union, depth: number, parent: ChartBox | null, labelOf: (id: string) => string | null) {
    const ids = [union.partner1Id, union.partner2Id].filter((id): id is string => !!id && !!this.index.person(id));
    return this.box(
      key,
      'couple',
      depth,
      parent,
      ids.map((id) => ({ personId: id, label: labelOf(id) })),
    );
  }

  /** Thẻ của vợ/chồng trong cặp này (hoặc thẻ đầu nếu cặp chỉ có một người). */
  private groupFrom(box: ChartBox, union: Union): number[] {
    if (box.type === 'couple') return box.cards.length === 2 ? [0, 1] : [0];
    const main = box.cards[0]!.personId;
    const spouseId = spouseOf(union, main);
    const s = spouseId ? box.cards.findIndex((c, i) => i > 0 && c.personId === spouseId) : -1;
    if (s < 0) return [0];
    // Chỉ có một vợ/chồng: nối từ khe giữa hai người như phả đồ truyền thống.
    return box.cards.length === 2 ? [0, s] : [s];
  }

  /**
   * Các con của một cặp (hoặc ô tham chiếu nếu đã vẽ ở chỗ khác).
   * @param asFamily người luôn được vẽ đầy đủ dù là con riêng (người đang xem)
   */
  addChildren(box: ChartBox, union: Union, queue: ChartBox[], asFamily?: string) {
    const kids = this.index.childrenOf(union.id);
    if (kids.length === 0) return;
    const group: ChartGroup = { unionId: union.id, from: this.groupFrom(box, union), children: [] };
    box.groups.push(group);
    const owner = this.claimed.get(union.id);
    if (owner) {
      const ref = this.box(`rc:${box.key}:${union.id}`, 'ref', box.depth + 1, box, [
        { personId: owner.cards[0]!.personId, label: 'Các con' },
      ]);
      ref.ref = 'children';
      group.children.push({ box: ref, kind: 'biological' });
      return;
    }
    this.claimed.set(union.id, box);
    for (const k of kids) {
      if (!this.index.person(k.childId)) continue;
      let child: ChartBox;
      if (this.home.has(k.childId)) {
        child = this.box(`r:${box.key}:${union.id}:${k.childId}`, 'ref', box.depth + 1, box, [
          { personId: k.childId, label: KIND_LABEL[k.kind] },
        ]);
        child.ref = 'person';
      } else if (k.kind === 'step' && k.childId !== asFamily) {
        // Con riêng của vợ/chồng: không phải con cháu trong họ, chỉ ghi tên.
        child = this.box(`s:${box.key}:${union.id}:${k.childId}`, 'family', box.depth + 1, box, [
          { personId: k.childId, label: KIND_LABEL.step },
        ]);
      } else {
        child = this.family(k.childId, box.depth + 1, box, KIND_LABEL[k.kind]);
        queue.push(child);
      }
      group.children.push({ box: child, kind: k.kind });
    }
  }

  /**
   * Vẽ con cháu theo chiều rộng.
   * @param stop hộp nào không vẽ tiếp con (vẫn ghi chú số con)
   */
  descend(start: ChartBox[], stop: (box: ChartBox) => boolean) {
    const queue = [...start];
    for (let i = 0; i < queue.length; i++) {
      const box = queue[i]!;
      if (stop(box)) {
        this.stopped.push(box);
        continue;
      }
      for (const u of this.index.unionsOf(box.cards[0]!.personId)) this.addChildren(box, u, queue);
    }
  }

  /** Ghi chú số con chưa vẽ của các hộp dừng lại (con chưa được vẽ ở nhánh khác). */
  noteStopped(suffix: string) {
    for (const box of this.stopped) {
      let count = 0;
      for (const u of this.index.unionsOf(box.cards[0]!.personId)) {
        if (!this.claimed.has(u.id)) count += this.index.childrenOf(u.id).length;
      }
      if (count > 0) box.note = `${count} con${suffix}`;
    }
  }
}

/**
 * Số hàng mở sẵn D (mở các hộp ở hàng < D, thấy các hàng 0..D): lớn nhất sao cho
 * mọi hàng thấy được không rộng quá `maxWidth`. Luôn mở ít nhất thủy tổ.
 */
function autoOpenDepth(byKey: Map<string, ChartBox>, maxWidth: number): number {
  const rowWidth: number[] = [];
  for (const b of byKey.values()) {
    rowWidth[b.depth] = (rowWidth[b.depth] ?? 0) + b.cards.length * APPROX_CARD_W + APPROX_BOX_GAP;
  }
  for (let d = 1; d < rowWidth.length; d++) {
    if ((rowWidth[d] ?? 0) > maxWidth) return Math.max(1, d - 1);
  }
  return rowWidth.length;
}

export interface ClanOptions {
  /** Chỉ dòng nam: con gái vẫn hiện (kèm chồng) nhưng không vẽ tiếp con cháu bên ngoại. */
  patrilineal: boolean;
  /** Độ rộng tối đa (px) khi mở sẵn, xem AUTO_OPEN_WIDTH. */
  autoOpenWidth?: number;
}

/** Phả đồ dòng họ, gốc là thủy tổ. null nếu chưa chọn thủy tổ. */
export function buildClanModel(index: TreeIndex, opts: ClanOptions): ChartModel | null {
  const rootPerson = index.root;
  if (!rootPerson) return null;
  const b = new Builder(index);
  const root = b.family(rootPerson.id, 0, null, 'Thủy tổ');
  b.descend(
    [root],
    (box) => box !== root && opts.patrilineal && index.person(box.cards[0]!.personId)?.gender === 'female',
  );
  b.noteStopped(opts.patrilineal ? ' (bên ngoại)' : '');
  const openDepth = autoOpenDepth(b.byKey, opts.autoOpenWidth ?? AUTO_OPEN_WIDTH);
  return {
    root,
    byKey: b.byKey,
    home: b.home,
    appearances: b.appearances,
    defaultOpen: (box) => box.depth < openDepth,
    locked: new Set(),
    focusDepth: 0,
  };
}

export interface AroundOptions {
  /** Số đời phía trên người đang xem (1 = cha mẹ). */
  up: number;
  /** Số đời con cháu phía dưới. */
  down: number;
}

const ANCESTOR_TITLES: Record<number, [string, string]> = {
  2: ['Ông', 'Bà'],
  3: ['Cụ ông', 'Cụ bà'],
  4: ['Kỵ ông', 'Kỵ bà'],
};

/** Nhãn tổ tiên: "Ông nội", "Bà ngoại", "Cụ ông"… (level 2 = ông bà). */
function ancestorLabel(gender: Gender, level: number, side: 'nội' | 'ngoại' | null): string | null {
  const titles = ANCESTOR_TITLES[level];
  if (!titles || gender === 'unknown') return null;
  const title = gender === 'male' ? titles[0] : titles[1];
  return level === 2 && side ? `${title} ${side}` : title;
}

/**
 * Phả đồ quanh một người: tổ tiên hai bên nội ngoại phía trên, anh chị em cùng
 * cha mẹ bên cạnh, con cháu phía dưới.
 */
export function buildAroundModel(index: TreeIndex, focusId: string, opts: AroundOptions): ChartModel | null {
  const focus = index.person(focusId);
  if (!focus) return null;
  const b = new Builder(index);
  const link = index.parentLinksOf(focusId)[0];
  const parents = link && opts.up >= 1 ? index.union(link.unionId) : undefined;

  let root: ChartBox;
  let focusBox: ChartBox;
  let focusDepth: number;
  /** Hàng bắt đầu vẽ con cháu: người đang xem và anh chị em. */
  const rowStarts: ChartBox[] = [];
  if (parents && link) {
    focusDepth = 1;
    const bio = biologicalParentsOf(index, focusId);
    const bioIds = new Set([bio?.partner1Id, bio?.partner2Id]);
    root = b.couple(`c:${parents.id}`, parents, 0, null, (id) =>
      parentLabel(index.person(id)!.gender, link.kind, bioIds.has(id)),
    );
    b.addChildren(root, parents, rowStarts, focusId);
    focusBox = b.home.get(focusId)!;
    addAncestors(index, b, root, 2, opts.up);
  } else {
    focusDepth = 0;
    root = focusBox = b.family(focusId, 0, null, null);
    rowStarts.push(root);
  }
  const maxDepth = focusDepth + opts.down;
  b.descend(rowStarts, (box) => box.depth >= maxDepth);
  b.noteStopped('');

  /** Hộp nằm trong nhánh của người đang xem (chính người đó hoặc con cháu). */
  const inFocusBranch = (box: ChartBox) => {
    for (let x: ChartBox | null = box; x; x = x.parent) if (x === focusBox) return true;
    return false;
  };
  return {
    root,
    byKey: b.byKey,
    home: b.home,
    appearances: b.appearances,
    defaultOpen: (box) => box === root || (inFocusBranch(box) && box.depth < maxDepth),
    locked: new Set(focusDepth === 1 ? [root.key] : []),
    focusDepth,
  };
}

/** Thêm các cặp cha mẹ phía trên từng thẻ của hộp, tới `maxLevel` đời trên người đang xem. */
function addAncestors(index: TreeIndex, b: Builder, box: ChartBox, level: number, maxLevel: number, side?: 'nội' | 'ngoại' | null) {
  if (level > maxLevel) return;
  box.cards.forEach((card, i) => {
    const person = index.person(card.personId);
    if (!person) return;
    const cardSide = side !== undefined ? side : person.gender === 'male' ? 'nội' : person.gender === 'female' ? 'ngoại' : null;
    const link = index.parentLinksOf(card.personId)[0];
    const union = link ? index.union(link.unionId) : undefined;
    if (!union) return;
    const up = b.couple(`a:${box.key}:${i}`, union, box.depth - 1, null, (id) =>
      ancestorLabel(index.person(id)!.gender, level, cardSide),
    );
    box.ancestors.push({ fromCard: i, box: up });
    addAncestors(index, b, up, level + 1, maxLevel, cardSide);
  });
}

/** Tên thứ bậc của một hàng so với người đang xem: "Cha mẹ", "Ông bà", "Con", "Cháu"… */
export function relativeRowLabel(offset: number): string | null {
  const labels: Record<number, string> = {
    [-4]: 'Kỵ',
    [-3]: 'Cụ',
    [-2]: 'Ông bà',
    [-1]: 'Cha mẹ',
    0: 'Anh chị em',
    1: 'Con',
    2: 'Cháu',
    3: 'Chắt',
    4: 'Chút',
    5: 'Chít',
  };
  return labels[offset] ?? null;
}
