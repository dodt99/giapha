import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type TreeData } from './api';
import { applyTreeChanges, emptyChanges } from './tree-changes';
import {
  biologicalParentsOf,
  buildTreeIndex,
  comparePersons,
  familyNameOf,
  lifeSpan,
  parentLabel,
  siblingsOf,
  spouseLabel,
} from './tree-index';
import type { ChildKind, Gender, Person, Union, UnionChild } from './types';

function person(id: string, gender: Gender = 'male', extra: Partial<Person> = {}): Person {
  return {
    id,
    fullName: id,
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
    ...extra,
  };
}

function union(id: string, p1: string, p2: string | null, r1: number | null = 1, r2: number | null = 1): Union {
  return {
    id,
    partner1Id: p1,
    partner2Id: p2,
    partner1Rank: r1,
    partner2Rank: p2 ? r2 : null,
    status: 'married',
    startDate: null,
    notes: null,
    createdAt: 0,
    updatedAt: 0,
  };
}

const child = (unionId: string, childId: string, birthOrder: number | null, kind: ChildKind = 'biological'): UnionChild => ({
  unionId,
  childId,
  kind,
  birthOrder,
});

/**
 * Ông A có hai vợ: B (vợ cả) và C (vợ hai).
 * A + B: con D (thứ 1), E (thứ 2). A + C: con F, con nuôi G.
 * D lấy H, có con I.
 */
function sample(): TreeData {
  return {
    version: 1,
    persons: [
      person('A'),
      person('B', 'female'),
      person('C', 'female'),
      person('D', 'male', { birth: { cal: 'solar', y: 1920 } }),
      person('E', 'female', { birth: { cal: 'solar', y: 1915 } }),
      person('F'),
      person('G'),
      person('H', 'female'),
      person('I'),
      person('X'),
    ],
    unions: [union('AC', 'A', 'C', 2, 1), union('AB', 'A', 'B', 1, 1), union('DH', 'D', 'H')],
    children: [
      child('AB', 'E', 2),
      child('AB', 'D', 1),
      child('AC', 'F', 1),
      child('AC', 'G', 2, 'adopted'),
      child('DH', 'I', 1),
    ],
    settings: { ...DEFAULT_SETTINGS, rootPersonId: 'A' },
  };
}

describe('buildTreeIndex', () => {
  const index = buildTreeIndex(sample());

  it('vợ/chồng theo thứ tự hôn nhân, con theo thứ tự con', () => {
    expect(index.unionsOf('A').map((u) => u.id)).toEqual(['AB', 'AC']);
    expect(index.unionsOf('C').map((u) => u.id)).toEqual(['AC']);
    expect(index.childrenOf('AB').map((c) => c.childId)).toEqual(['D', 'E']);
    expect(index.unionsOf('X')).toEqual([]);
  });

  it('đời tính từ thủy tổ; người không nối được thì không có đời', () => {
    expect(index.root?.id).toBe('A');
    expect(index.generation('A')).toBe(1);
    expect(index.generation('C')).toBe(1);
    expect(index.generation('G')).toBe(2);
    expect(index.generation('I')).toBe(3);
    expect(index.generation('X')).toBeUndefined();
    expect(index.isDescendant('H')).toBe(false);
    expect(index.isDescendant('I')).toBe(true);
  });

  it('chưa chọn thủy tổ: không có đời', () => {
    const noRoot = buildTreeIndex({ ...sample(), settings: DEFAULT_SETTINGS });
    expect(noRoot.root).toBeUndefined();
    expect(noRoot.generation('A')).toBeUndefined();
  });

  it('cha mẹ ruột và anh chị em', () => {
    expect(biologicalParentsOf(index, 'D')?.id).toBe('AB');
    expect(biologicalParentsOf(index, 'G')).toBeUndefined();
    const s = siblingsOf(index, 'D');
    expect(s.full.map((p) => p.id)).toEqual(['E']);
    // G là con nuôi nên không tính là anh em ruột
    expect(s.half.map((h) => [h.person.id, h.via.id])).toEqual([['F', 'A']]);
    expect(siblingsOf(index, 'X')).toEqual({ full: [], half: [] });
  });

  it('xếp danh sách theo đời, năm sinh, tên', () => {
    const order = [...index.tree.persons].sort(comparePersons(index)).map((p) => p.id);
    expect(order).toEqual(['A', 'B', 'C', 'E', 'D', 'F', 'G', 'H', 'I', 'X']);
  });
});

describe('nhãn', () => {
  it('vợ/chồng', () => {
    expect(spouseLabel('female', 1, 1)).toBe('Vợ');
    expect(spouseLabel('female', 1, 2)).toBe('Vợ cả');
    expect(spouseLabel('female', 2, 2)).toBe('Vợ hai');
    expect(spouseLabel('female', 4, 4)).toBe('Vợ tư');
    expect(spouseLabel('female', 12, 12)).toBe('Vợ thứ 12');
    expect(spouseLabel('male', 2, 2)).toBe('Chồng thứ 2');
    expect(spouseLabel('male', 1, 1)).toBe('Chồng');
    expect(spouseLabel(null, null, 3)).toBe('Vợ/chồng');
  });

  it('cha mẹ', () => {
    expect(parentLabel('male', 'biological', true)).toBe('Cha');
    expect(parentLabel('female', 'adopted', false)).toBe('Mẹ nuôi');
    expect(parentLabel('male', 'step', false)).toBe('Cha dượng');
    expect(parentLabel('female', 'step', false)).toBe('Mẹ kế');
    expect(parentLabel('female', 'step', true)).toBe('Mẹ');
  });

  it('năm sinh – mất', () => {
    expect(lifeSpan({ birth: { cal: 'solar', y: 1890 }, death: { cal: 'solar', y: 1945 }, living: 'deceased' })).toBe(
      '1890 – 1945',
    );
    expect(lifeSpan({ birth: { cal: 'solar', y: 1990 }, death: null, living: 'alive' })).toBe('sinh 1990');
    expect(lifeSpan({ birth: { cal: 'solar', y: 1850, qual: 'about' }, death: null, living: 'deceased' })).toBe(
      '~1850 – ?',
    );
    expect(lifeSpan({ birth: null, death: { cal: 'lunar', m: 3, d: 12 }, living: 'deceased' })).toBe('');
    // Ngày âm đủ ngày tháng năm: đổi ra năm dương (12/12 Giáp Thân 1944 là tháng 1/1945)
    expect(lifeSpan({ birth: null, death: { cal: 'lunar', y: 1944, m: 12, d: 12 }, living: 'deceased' })).toBe(
      '? – 1945',
    );
  });

  it('họ', () => {
    expect(familyNameOf('  Nguyễn Văn A ')).toBe('Nguyễn');
    expect(familyNameOf('')).toBe('');
  });
});

describe('applyTreeChanges', () => {
  it('thêm, sửa, xóa mà không đổi bản cũ', () => {
    const tree = sample();
    const changes = emptyChanges();
    changes.persons.upsert.push(person('A', 'male', { fullName: 'Ông A' }), person('Z'));
    changes.persons.remove.push('X');
    changes.children.remove.push({ unionId: 'AC', childId: 'G' });
    changes.children.upsert.push(child('AB', 'E', 3));
    const next = applyTreeChanges(tree, 2, changes);
    expect(next.version).toBe(2);
    expect(next.persons.map((p) => p.id)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'Z']);
    expect(next.persons[0]!.fullName).toBe('Ông A');
    expect(next.children.find((c) => c.childId === 'E')?.birthOrder).toBe(3);
    expect(next.children.some((c) => c.childId === 'G')).toBe(false);
    expect(next.unions).toBe(tree.unions);
    expect(tree.persons[0]!.fullName).toBe('A');
  });
});
