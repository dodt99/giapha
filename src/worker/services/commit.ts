import { eq, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { Db } from '../db/client';
import { auditLog, meta } from '../db/schema';

export type Statement = BatchItem<'sqlite'>;

export interface AuditInput {
  entity: 'person' | 'union' | 'union_child' | 'settings' | 'invite';
  entityId: string;
  action: 'create' | 'update' | 'delete';
  before?: unknown;
  after?: unknown;
}

function auditStatements(db: Db, actor: string, audits: AuditInput[]): Statement[] {
  const at = Date.now();
  return audits.map((a) =>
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
}

/**
 * Ghi một thay đổi dữ liệu gia phả: các câu lệnh, nhật ký và tăng data_version
 * chạy trong cùng một batch (một transaction của D1). Trả về data_version mới.
 */
export async function commit(db: Db, actor: string, statements: Statement[], audits: AuditInput[]): Promise<number> {
  const bump = db
    .update(meta)
    .set({ dataVersion: sql`${meta.dataVersion} + 1` })
    .where(eq(meta.id, 1))
    .returning({ version: meta.dataVersion });
  // Câu tăng phiên bản đặt cuối cùng để trả về giá trị sau khi mọi thay đổi đã ghi.
  const batch: Statement[] = [...statements, ...auditStatements(db, actor, audits), bump];
  const results = await db.batch(batch as [Statement, ...Statement[]]);
  const [row] = results.at(-1) as { version: number }[];
  if (!row) throw new Error('Thiếu dòng meta: chưa chạy migration?');
  return row.version;
}

/**
 * Ghi thay đổi không thuộc dữ liệu gia phả (ví dụ lời mời): câu lệnh và nhật ký
 * trong cùng một batch, không tăng data_version.
 */
export async function commitWithoutVersion(
  db: Db,
  actor: string,
  statements: Statement[],
  audits: AuditInput[],
): Promise<void> {
  const batch: Statement[] = [...statements, ...auditStatements(db, actor, audits)];
  await db.batch(batch as [Statement, ...Statement[]]);
}

export async function currentVersion(db: Db): Promise<number> {
  const row = await db.select({ version: meta.dataVersion }).from(meta).where(eq(meta.id, 1)).get();
  return row?.version ?? 0;
}
