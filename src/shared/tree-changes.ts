import type { TreeChanges, TreeData } from './api';
import type { UnionChild } from './types';

export const emptyChanges = (): TreeChanges => ({
  persons: { upsert: [], remove: [] },
  unions: { upsert: [], remove: [] },
  children: { upsert: [], remove: [] },
});

const childKey = (c: Pick<UnionChild, 'unionId' | 'childId'>) => `${c.unionId}/${c.childId}`;

function applyRows<T>(rows: readonly T[], key: (row: T) => string, upsert: readonly T[], remove: readonly string[]): T[] {
  if (upsert.length === 0 && remove.length === 0) return rows as T[];
  const removed = new Set(remove);
  const updated = new Map(upsert.map((row) => [key(row), row]));
  const result: T[] = [];
  for (const row of rows) {
    const k = key(row);
    if (removed.has(k)) continue;
    const next = updated.get(k);
    result.push(next ?? row);
    updated.delete(k);
  }
  // Những dòng mới thêm
  result.push(...updated.values());
  return result;
}

/**
 * Áp kết quả một thao tác ghi vào bản dữ liệu đã tải, trả về bản mới (không sửa
 * bản cũ). Chỉ dùng khi `version` là phiên bản ngay sau `tree.version`; nếu không
 * thì đã có thay đổi khác chen vào, phải tải lại toàn bộ.
 */
export function applyTreeChanges(tree: TreeData, version: number, changes: TreeChanges): TreeData {
  return {
    version,
    persons: applyRows(tree.persons, (p) => p.id, changes.persons.upsert, changes.persons.remove),
    unions: applyRows(tree.unions, (u) => u.id, changes.unions.upsert, changes.unions.remove),
    children: applyRows(tree.children, childKey, changes.children.upsert, changes.children.remove.map(childKey)),
    settings: changes.settings ?? tree.settings,
  };
}
