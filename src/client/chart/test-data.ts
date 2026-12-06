/** Dữ liệu mẫu cho test phả đồ (chỉ dùng trong test). */
import { DEFAULT_SETTINGS, type TreeData } from '../../shared/api';
import { buildTreeIndex, type TreeIndex } from '../../shared/tree-index';
import type { ChildKind, Gender, Person, Union, UnionChild } from '../../shared/types';

export function person(id: string, gender: Gender = 'male'): Person {
  return {
    id,
    fullName: `Người ${id}`,
    commonName: null,
    otherNames: null,
    gender,
    living: 'unknown',
    birth: null,
    death: null,
    burialPlace: null,
    notes: null,
    createdAt: 0,
    updatedAt: 0,
  };
}

export function union(id: string, p1: string, p2: string | null, r1: number | null = 1, r2: number | null = 1): Union {
  return {
    id,
    partner1Id: p1,
    partner2Id: p2,
    partner1Rank: p2 ? r1 : null,
    partner2Rank: p2 ? r2 : null,
    status: 'married',
    startDate: null,
    notes: null,
    createdAt: 0,
    updatedAt: 0,
  };
}

export const child = (unionId: string, childId: string, birthOrder: number | null = null, kind: ChildKind = 'biological'): UnionChild => ({
  unionId,
  childId,
  kind,
  birthOrder,
});

/** Viết gọn: "A" là nam, "B:f" là nữ. */
export function makeIndex(spec: {
  persons: string[];
  unions: Union[];
  children: UnionChild[];
  root?: string | null;
}): TreeIndex {
  const data: TreeData = {
    version: 1,
    persons: spec.persons.map((s) => {
      const [id, g] = s.split(':');
      return person(id!, g === 'f' ? 'female' : g === 'u' ? 'unknown' : 'male');
    }),
    unions: spec.unions,
    children: spec.children,
    settings: { ...DEFAULT_SETTINGS, rootPersonId: spec.root === undefined ? spec.persons[0]!.split(':')[0]! : spec.root },
  };
  return buildTreeIndex(data);
}

/**
 * Ông A (thủy tổ) có hai vợ: B (vợ cả), C (vợ hai).
 * - A + B: D, E (gái). A + C: F, con nuôi G, con riêng S (con của C).
 * - D + H: I.  E + J (rể): K.  F (một mình): L (gái).
 * - I cưới L (anh em họ): M.
 * - Cha mẹ của A: P + Q.
 */
export function sampleIndex(): TreeIndex {
  return makeIndex({
    persons: ['A', 'B:f', 'C:f', 'D', 'E:f', 'F', 'G', 'S', 'H:f', 'I', 'J', 'K', 'L:f', 'M', 'P', 'Q:f'],
    unions: [
      union('AB', 'A', 'B', 1),
      union('AC', 'A', 'C', 2),
      union('DH', 'D', 'H'),
      union('EJ', 'E', 'J'),
      union('F0', 'F', null),
      union('IL', 'I', 'L'),
      union('PQ', 'P', 'Q'),
    ],
    children: [
      child('AB', 'D', 1),
      child('AB', 'E', 2),
      child('AC', 'F', 1),
      child('AC', 'G', 2, 'adopted'),
      child('AC', 'S', null, 'step'),
      child('DH', 'I', 1),
      child('EJ', 'K', 1),
      child('F0', 'L', 1),
      child('IL', 'M', 1),
      child('PQ', 'A', 1),
    ],
  });
}
