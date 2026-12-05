import { sql } from 'drizzle-orm';
import type { Db } from '../db/client';

/**
 * Trả về người đầu tiên trong `candidates` là chính `personId` hoặc con cháu
 * của `personId` (theo mọi quan hệ cha mẹ – con), null nếu không có.
 * Dùng để chặn vòng lặp: không ai được làm con của chính con cháu mình.
 */
export async function findSelfOrDescendant(db: Db, personId: string, candidates: string[]): Promise<string | null> {
  if (candidates.length === 0) return null;
  const list = sql.join(
    candidates.map((c) => sql`${c}`),
    sql`, `,
  );
  const row = await db.get<{ id: string }>(sql`
    WITH RECURSIVE d(id) AS (
      SELECT ${personId}
      UNION
      SELECT uc.child_id FROM d
        JOIN unions u ON u.partner1_id = d.id
        JOIN union_children uc ON uc.union_id = u.id
      UNION
      SELECT uc.child_id FROM d
        JOIN unions u ON u.partner2_id = d.id
        JOIN union_children uc ON uc.union_id = u.id
    )
    SELECT id FROM d WHERE id IN (${list}) LIMIT 1
  `);
  return row?.id ?? null;
}
