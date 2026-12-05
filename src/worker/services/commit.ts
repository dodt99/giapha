import { eq, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { Db } from '../db/client';
import { auditLog, meta } from '../db/schema';

export type Statement = BatchItem<'sqlite'>;

export interface AuditInput {
  entity: 'person' | 'union' | 'union_child' | 'settings';
  entityId: string;
  action: 'create' | 'update' | 'delete';
  before?: unknown;
  after?: unknown;
}

/**
 * Ghi một thay đổi: các câu lệnh dữ liệu, nhật ký và tăng data_version chạy
 * trong cùng một batch (một transaction của D1). Trả về data_version mới.
 */
export async function commit(db: Db, actor: string, statements: Statement[], audits: AuditInput[]): Promise<number> {
  const at = Date.now();
  const auditStatements = audits.map((a) =>
    db.insert(auditLog).values({
      at,
      actor,
      entity: a.entity,
      entityId: a.entityId,
      action: a.action,
      before: a.before ?? null,
      after: a.after ?? null,
    }),
  );
  const bump = db
    .update(meta)
    .set({ dataVersion: sql`${meta.dataVersion} + 1` })
    .where(eq(meta.id, 1))
    .returning({ version: meta.dataVersion });
  // Câu tăng phiên bản đặt cuối cùng để trả về giá trị sau khi mọi thay đổi đã ghi.
  const batch: Statement[] = [...statements, ...auditStatements, bump];
  const results = await db.batch(batch as [Statement, ...Statement[]]);
  const [row] = results.at(-1) as { version: number }[];
  if (!row) throw new Error('Thiếu dòng meta: chưa chạy migration?');
  return row.version;
}

export async function currentVersion(db: Db): Promise<number> {
  const row = await db.select({ version: meta.dataVersion }).from(meta).where(eq(meta.id, 1)).get();
  return row?.version ?? 0;
}
