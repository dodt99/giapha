import { describe, expect, it } from 'vitest';
import { computeGenerations } from './generation';
import type { ChildKind } from './types';

/*
 * Gia đình mẫu:
 *
 *   A ═ B (vợ cả)        A ═ B2 (vợ hai)         P1 ═ P2
 *   ├── C (con trai)      └── E                    └── F
 *   ├── D (con gái)
 *   ├── L (con nuôi)
 *   └── S (con riêng của B)
 *
 *   C ═ F  → G            D ═ H → I            H ═ K → J (con của H với vợ trước)
 *   Z: không liên quan
 */
const unions = [
  { id: 'u1', partner1Id: 'A', partner2Id: 'B' },
  { id: 'u2', partner1Id: 'A', partner2Id: 'B2' },
  { id: 'u3', partner1Id: 'C', partner2Id: 'F' },
  { id: 'u4', partner1Id: 'P1', partner2Id: 'P2' },
  { id: 'u5', partner1Id: 'H', partner2Id: 'D' },
  { id: 'u6', partner1Id: 'H', partner2Id: 'K' },
  { id: 'u7', partner1Id: 'Z', partner2Id: null },
];
const child = (unionId: string, childId: string, kind: ChildKind = 'biological') => ({ unionId, childId, kind });
const children = [
  child('u1', 'C'),
  child('u1', 'D'),
  child('u1', 'L', 'adopted'),
  child('u1', 'S', 'step'),
  child('u2', 'E'),
  child('u3', 'G'),
  child('u4', 'F'),
  child('u5', 'I'),
  child('u6', 'J'),
];

describe('computeGenerations', () => {
  const { generation, descendants } = computeGenerations('A', unions, children);
  const gen = Object.fromEntries(generation);

  it('thủy tổ là đời 1, con cháu qua cả con trai và con gái', () => {
    expect(gen).toMatchObject({ A: 1, C: 2, D: 2, E: 2, G: 3, I: 3 });
  });

  it('vợ/chồng cùng đời với người phối ngẫu, kể cả nhiều vợ', () => {
    expect(gen).toMatchObject({ B: 1, B2: 1, F: 2, H: 2 });
  });

  it('con nuôi được tính là con cháu; con riêng có đời nhưng không phải con cháu', () => {
    expect(gen.L).toBe(2);
    expect(descendants.has('L')).toBe(true);
    expect(gen.S).toBe(2);
    expect(descendants.has('S')).toBe(false);
  });

  it('họ hàng bên dâu/rể được tính theo quan hệ', () => {
    expect(gen).toMatchObject({ P1: 1, P2: 1, K: 2, J: 3 });
    expect(descendants.has('F')).toBe(false);
    expect(descendants.has('J')).toBe(false);
  });

  it('người không nối được tới thủy tổ không có đời', () => {
    expect(generation.has('Z')).toBe(false);
  });

  it('danh sách con cháu', () => {
    expect([...descendants].sort()).toEqual(['A', 'C', 'D', 'E', 'G', 'I', 'L']);
  });

  it('nhiều đường đến cùng một người: lấy đời nhỏ nhất', () => {
    // G là cháu (đời 3) nhưng cũng được A ═ B nhận làm con nuôi (đời 2)
    const r = computeGenerations('A', unions, [...children, child('u1', 'G', 'adopted')]);
    expect(r.generation.get('G')).toBe(2);
  });

  it('thủy tổ chưa có quan hệ nào', () => {
    const r = computeGenerations('X', unions, children);
    expect(Object.fromEntries(r.generation)).toEqual({ X: 1 });
  });
});
