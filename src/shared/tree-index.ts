/**
 * Tra cứu nhanh trên dữ liệu gia phả đã tải (client tính toán ngay trên máy):
 * vợ/chồng, con, cha mẹ, anh chị em, đời thứ mấy; kèm các nhãn quan hệ tiếng Việt.
 */
import type { TreeData } from './api';
import { approxSolarYear, flexSortKey, type FlexDate } from './flexdate';
import { computeGenerations } from './generation';
import type { CalendarOptions } from './lunar';
import type { ChildKind, Gender, Person, Union, UnionChild } from './types';

const KIND_ORDER: Record<ChildKind, number> = { biological: 0, adopted: 1, step: 2 };

export interface TreeIndex {
  readonly tree: TreeData;
  readonly calendar: CalendarOptions;
  /** Thủy tổ (nếu đã chọn và còn tồn tại). */
  readonly root: Person | undefined;
  person(id: string): Person | undefined;
  union(id: string): Union | undefined;
  /** Các cặp hôn nhân của một người, theo thứ tự hôn nhân của người đó. */
  unionsOf(personId: string): Union[];
  /** Con của một cặp, theo thứ tự con. */
  childrenOf(unionId: string): UnionChild[];
  /** Các cặp cha mẹ của một người: ruột trước, rồi nuôi, rồi kế. */
  parentLinksOf(personId: string): UnionChild[];
  /** Đời thứ mấy (thủy tổ = 1); undefined nếu chưa chọn thủy tổ hoặc chưa nối được tới thủy tổ. */
  generation(personId: string): number | undefined;
  /** Có phải con cháu (ruột hoặc nuôi) của thủy tổ không. */
  isDescendant(personId: string): boolean;
}

export function spouseOf(union: Union, personId: string): string | null {
  return union.partner1Id === personId ? union.partner2Id : union.partner1Id;
}

/** Cuộc hôn nhân thứ mấy của `personId` trong cặp này. */
export function rankOf(union: Union, personId: string): number | null {
  return union.partner1Id === personId ? union.partner1Rank : union.partner2Rank;
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

const byNullableNumber = (a: number | null, b: number | null) => (a ?? 1e9) - (b ?? 1e9);

export function buildTreeIndex(tree: TreeData): TreeIndex {
  const calendar: CalendarOptions = { cutoverYear: tree.settings.calendarCutoverYear };
  const persons = new Map(tree.persons.map((p) => [p.id, p]));
  const unions = new Map(tree.unions.map((u) => [u.id, u]));
  const unionsOf = new Map<string, Union[]>();
  for (const u of tree.unions) {
    push(unionsOf, u.partner1Id, u);
    if (u.partner2Id) push(unionsOf, u.partner2Id, u);
  }
  for (const [personId, list] of unionsOf) {
    list.sort((a, b) => byNullableNumber(rankOf(a, personId), rankOf(b, personId)) || a.createdAt - b.createdAt);
  }

  const childrenOf = new Map<string, UnionChild[]>();
  const parentLinksOf = new Map<string, UnionChild[]>();
  for (const c of tree.children) {
    push(childrenOf, c.unionId, c);
    push(parentLinksOf, c.childId, c);
  }
  const birthKey = (id: string) => flexSortKey(persons.get(id)?.birth, calendar);
  for (const list of childrenOf.values()) {
    list.sort((a, b) => byNullableNumber(a.birthOrder, b.birthOrder) || byNullableNumber(birthKey(a.childId), birthKey(b.childId)));
  }
  for (const list of parentLinksOf.values()) list.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);

  const rootId = tree.settings.rootPersonId;
  const root = rootId ? persons.get(rootId) : undefined;
  const generations = root ? computeGenerations(root.id, tree.unions, tree.children) : null;

  return {
    tree,
    calendar,
    root,
    person: (id) => persons.get(id),
    union: (id) => unions.get(id),
    unionsOf: (id) => unionsOf.get(id) ?? [],
    childrenOf: (id) => childrenOf.get(id) ?? [],
    parentLinksOf: (id) => parentLinksOf.get(id) ?? [],
    generation: (id) => generations?.generation.get(id),
    isDescendant: (id) => generations?.descendants.has(id) ?? false,
  };
}

// ---------- Quan hệ suy ra ----------

/** Cha mẹ ruột (cặp đầu tiên có kind = biological). */
export function biologicalParentsOf(index: TreeIndex, personId: string): Union | undefined {
  const link = index.parentLinksOf(personId).find((l) => l.kind === 'biological');
  return link ? index.union(link.unionId) : undefined;
}

export interface Siblings {
  /** Anh chị em cùng cha cùng mẹ (cùng cặp cha mẹ ruột), theo thứ tự con. */
  full: Person[];
  /** Anh chị em cùng cha khác mẹ hoặc cùng mẹ khác cha, kèm người cha/mẹ chung. */
  half: { person: Person; via: Person }[];
}

export function siblingsOf(index: TreeIndex, personId: string): Siblings {
  const parents = biologicalParentsOf(index, personId);
  if (!parents) return { full: [], half: [] };
  const seen = new Set([personId]);
  const full: Person[] = [];
  for (const c of index.childrenOf(parents.id)) {
    const p = index.person(c.childId);
    if (p && c.kind === 'biological' && !seen.has(p.id)) {
      seen.add(p.id);
      full.push(p);
    }
  }
  const half: Siblings['half'] = [];
  for (const parentId of [parents.partner1Id, parents.partner2Id]) {
    const via = parentId ? index.person(parentId) : undefined;
    if (!via) continue;
    for (const u of index.unionsOf(via.id)) {
      if (u.id === parents.id) continue;
      for (const c of index.childrenOf(u.id)) {
        const p = index.person(c.childId);
        if (p && c.kind === 'biological' && !seen.has(p.id)) {
          seen.add(p.id);
          half.push({ person: p, via });
        }
      }
    }
  }
  return { full, half };
}

// ---------- Nhãn tiếng Việt ----------

const ORDINAL = ['', 'cả', 'hai', 'ba', 'tư', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'];

/**
 * Nhãn vợ/chồng nhìn từ phía một người: "Vợ", "Vợ cả", "Vợ hai", "Chồng",
 * "Chồng thứ 2"…
 * @param rank cuộc hôn nhân thứ mấy của người đang xem
 * @param count người đang xem có bao nhiêu cuộc hôn nhân
 */
export function spouseLabel(spouseGender: Gender | null, rank: number | null, count: number): string {
  const many = count > 1 && rank !== null;
  if (spouseGender === 'female') return many ? `Vợ ${ORDINAL[rank] ?? `thứ ${rank}`}` : 'Vợ';
  if (spouseGender === 'male') return many ? `Chồng thứ ${rank}` : 'Chồng';
  return many ? `Vợ/chồng thứ ${rank}` : 'Vợ/chồng';
}

/**
 * Nhãn cha/mẹ của một người: Cha, Mẹ, Cha nuôi, Mẹ nuôi, Cha dượng, Mẹ kế.
 * @param isBiological người này có phải cha/mẹ ruột không (dùng cho cặp "con riêng")
 */
export function parentLabel(gender: Gender, kind: ChildKind, isBiological: boolean): string {
  const base = gender === 'male' ? 'Cha' : gender === 'female' ? 'Mẹ' : 'Cha/mẹ';
  if (kind === 'adopted') return `${base} nuôi`;
  if (kind === 'step' && !isBiological) {
    return gender === 'male' ? 'Cha dượng' : gender === 'female' ? 'Mẹ kế' : 'Cha/mẹ kế';
  }
  return base;
}

export const CHILD_KIND_LABELS: Record<ChildKind, string> = {
  biological: 'con ruột',
  adopted: 'con nuôi',
  step: 'con riêng',
};

export const GENDER_LABELS: Record<Gender, string> = { male: 'Nam', female: 'Nữ', unknown: 'Không rõ' };

const yearText = (fd: FlexDate | null, cal: CalendarOptions) => {
  const y = approxSolarYear(fd, cal);
  if (y === null) return null;
  return fd?.qual === 'about' ? `~${y}` : String(y);
};

/** Năm sinh – năm mất gọn cho danh sách và phả đồ: "1890 – 1945", "sinh 1990", "? – 1945". */
export function lifeSpan(person: Pick<Person, 'birth' | 'death' | 'living'>, cal: CalendarOptions = {}): string {
  const b = yearText(person.birth, cal);
  const d = yearText(person.death, cal);
  if (b && d) return `${b} – ${d}`;
  if (b) return person.living === 'deceased' ? `${b} – ?` : `sinh ${b}`;
  if (d) return `? – ${d}`;
  return '';
}

/** Họ (chữ đầu của họ tên), để gợi ý khi thêm con. */
export function familyNameOf(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? '';
}

/** So sánh để xếp danh sách: theo đời, rồi năm sinh, rồi tên. */
export function comparePersons(index: TreeIndex): (a: Person, b: Person) => number {
  return (a, b) =>
    byNullableNumber(index.generation(a.id) ?? null, index.generation(b.id) ?? null) ||
    byNullableNumber(flexSortKey(a.birth, index.calendar), flexSortKey(b.birth, index.calendar)) ||
    a.fullName.localeCompare(b.fullName, 'vi');
}
