import type { Union, UnionChild } from './types';

export interface GenerationResult {
  /** Đời thứ mấy của từng người (thủy tổ = 1). Người chưa nối được tới thủy tổ không có trong Map. */
  generation: Map<string, number>;
  /** Những người là con cháu (ruột hoặc nuôi) của thủy tổ, kể cả thủy tổ. */
  descendants: Set<string>;
}

type UnionLike = Pick<Union, 'id' | 'partner1Id' | 'partner2Id'>;
type ChildLike = Pick<UnionChild, 'unionId' | 'childId' | 'kind'>;

/**
 * Tính đời cho mọi người, bắt đầu từ thủy tổ (đời 1).
 *
 * 1. Con cháu (ruột và nuôi, qua cả con trai lẫn con gái) của thủy tổ: con = đời
 *    cha mẹ + 1. Nếu đến một người bằng nhiều đường, lấy đời nhỏ nhất.
 * 2. Vợ/chồng của con cháu: cùng đời với người phối ngẫu.
 * 3. Những người còn lại nối được qua quan hệ gia đình (cha mẹ của dâu/rể, con
 *    riêng…): con +1, cha mẹ −1, vợ/chồng giữ nguyên, tính từ người gần nhất đã có đời.
 */
export function computeGenerations(
  rootId: string,
  unions: readonly UnionLike[],
  children: readonly ChildLike[],
): GenerationResult {
  const unionById = new Map(unions.map((u) => [u.id, u]));
  const unionsOf = new Map<string, UnionLike[]>();
  for (const u of unions) {
    for (const p of [u.partner1Id, u.partner2Id]) {
      if (p) unionsOf.set(p, [...(unionsOf.get(p) ?? []), u]);
    }
  }
  const childrenOf = new Map<string, ChildLike[]>();
  const parentUnionsOf = new Map<string, UnionLike[]>();
  for (const c of children) {
    childrenOf.set(c.unionId, [...(childrenOf.get(c.unionId) ?? []), c]);
    const u = unionById.get(c.unionId);
    if (u) parentUnionsOf.set(c.childId, [...(parentUnionsOf.get(c.childId) ?? []), u]);
  }
  const spouseOf = (u: UnionLike, p: string) => (u.partner1Id === p ? u.partner2Id : u.partner1Id);

  const generation = new Map<string, number>();
  const descendants = new Set<string>();
  generation.set(rootId, 1);
  descendants.add(rootId);

  // 1. Con cháu: BFS theo tầng nên lần đầu gặp là đời nhỏ nhất.
  const order: string[] = [rootId];
  for (let i = 0; i < order.length; i++) {
    const p = order[i]!;
    const g = generation.get(p)!;
    for (const u of unionsOf.get(p) ?? []) {
      for (const c of childrenOf.get(u.id) ?? []) {
        if (c.kind === 'step' || descendants.has(c.childId)) continue;
        descendants.add(c.childId);
        generation.set(c.childId, g + 1);
        order.push(c.childId);
      }
    }
  }

  // 2. Vợ/chồng của con cháu (duyệt theo đời tăng dần để lấy đời nhỏ nhất).
  for (const p of order) {
    for (const u of unionsOf.get(p) ?? []) {
      const s = spouseOf(u, p);
      if (s && !generation.has(s)) generation.set(s, generation.get(p)!);
    }
  }

  // 3. Những người còn lại.
  const queue = [...generation.keys()];
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]!;
    const g = generation.get(p)!;
    const visit = (q: string | null, gq: number) => {
      if (q && !generation.has(q)) {
        generation.set(q, gq);
        queue.push(q);
      }
    };
    for (const u of unionsOf.get(p) ?? []) {
      visit(spouseOf(u, p), g);
      for (const c of childrenOf.get(u.id) ?? []) visit(c.childId, g + 1);
    }
    for (const u of parentUnionsOf.get(p) ?? []) {
      visit(u.partner1Id, g - 1);
      visit(u.partner2Id, g - 1);
    }
  }

  return { generation, descendants };
}
